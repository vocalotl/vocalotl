# Bad recordings: which takes count (design rule, 2026-12-21)

Owner, 2026-12-21, on QA round 2 item O1 (`docs/qa/release-1-internal-qa-round-2.md`: Rainbow read on the Storm tile was saved as a normal Storm result, 38 of 100 words found): "No we should detect bad recordings in general." This replaces the "Sounds like Rainbow / Save as Rainbow" flow proposed in `qa2-review-1.md` (O1). Design and rule only: no app code. Nothing here is approved until the owner answers `bad-recordings-review-1.md`. No locked set was scored for this document; every number below is quoted from an existing, already-scored result.

## Three outcomes

| Outcome | What happens | Screen |
|---|---|---|
| **Fatal** | The measures cannot be trusted. Nothing is saved (not in history, Progress, Home, the map or the export), the user is asked to retake. | "Not saved" (`mockups/badrec.html`, drawn as "Not counted"; renamed by the owner) |
| **Caveat** | Saved and shown, with hollow markers. Not used for any change claim, trend, baseline or goal progress (the same exclusion as "Not compared · Different mic"); a hollow point on Progress charts. Scope can be one measure. | Saved result, "Not compared · reason" (`mockups/badrec-caveat.html`) |
| **Note** | Information only, in the Recording checks list. Counts normally. | existing checks chip |

A take with several failures shows the first fatal reason in this order: Too quiet, Too noisy, Voice Isolation, Didn't match the text, Too short, Not enough speech. Audio causes come first because they also make the words go missing, and their fix is different.

## The rule, check by check

"Provisional" = no evidence measures the effect on our numbers; the rule was picked to protect the change claims and should be re-derived when evidence exists (plan, "M0 results": thresholds derived from how much each problem shifts the measures).

### Passage match (crates/align gate, `passesGate`, `detectPassage`)

| Check (code) | Rule | Outcome | Evidence |
|---|---|---|---|
| Words found < 80% of the script, or unmatched audio (garbage) > 25% of the take (`incomplete-read`, `unmatched-speech`) | the existing gate, unchanged | **Fatal**: "Didn't match the text" if garbage > 25%, else "Too short" | Validated and pre-registered (`docs/research/mfa-labels-results.md` B, `passage-shift-results.md`, `extra-passages.md`): right text passes 104/104, 105/105, 105/105 real VCTK takes (words found min 88.0%, garbage max 4.6%) and 40/40 synthetic (24/24 + 16/16); wrong text passes 0/314 real (words 40–48% median before the relabel, 38% after for Rainbow takes; garbage max 53%) and 0/168 synthetic (0/120 + 0/48). English read-aloud corpus takes only. QA O1 (38/100 words) fails it. Not tested: humans stopping part-way, or reading in noise; a good reading that fails is asked to retake, the safe direction. |
| Too short for the script (`too-short`), no alignment (`no-alignment`), no vowels or fuse fallback (`no-vowels`) | as shipped | **Fatal** (already not saved): "Too short" / "Not enough speech" (no words meter: the screen is the same without it) | `too-short` is a physical floor (minimum phone durations). The resonance change threshold (7.6%, `change.ts`) is validated only on sessions where fuse ran without fallback (`docs/research/pitch-sdc-dev-results.md`). |
| Vowels used < 20 (`few-vowels`) | as shipped | **Caveat, resonance only**. Provisional | The 20 is hand-picked (`quality.ts`). The reading's own interval enters the change rule, but its 1.95 inflation was fitted on dev readings with many vowels (plan, M1 estimator result), not on thin ones. Rare once the gate passes. |
| Mean vowel confidence < 0.5 (`unsure-alignment`) | demote | **Note**. Provisional | No validation of 0.5. Real crowd recordings average 0.52 *word* confidence (FLEURS, `crates/align/README.md`; the check uses vowel confidence, which has no such figure), so 0.5 sits near the middle of normal takes and a caveat could exclude many of them (unmeasured). Vowel midpoints stay 94–98% right in every tested condition (same README). To do: its distribution on dev takes (no locked data). |

### Audio checks (`crates/dsp/src/checks.rs`, `quality.ts`)

| Check (code, result label) | Rule | Outcome | Evidence |
|---|---|---|---|
| Voice over noise: SNR from the aligner's silence and speech (`passage.snrDb`, power ratio) | < 11 dB (15 dB before the rejection-rate revision below, which supersedes this row) | **Fatal**: "Too noisy". Provisional (fatal is a judgement); 11-20 dB: breathiness and resonance Not compared, per measure | The resonance benchmark's clean arm spans 15–40 dB SNR (white noise, power ratio, `bench/vtlgen/gen.py`), where fuse scores RMSE 0.0158, slope 0.899. Below 15 dB the only evidence is the synthetic stress arm (10–20 dB, plus a 300–3400 Hz µ-law phone channel, glottis quality 0.85–1.0 and open velum on every token, `bench/PREREGISTRATION_v3.md`): RMSE 0.0425, slope 0.661 (`bench/RESULTS_v3.md`), almost three times the error and a third of real change lost. That arm changes five things at once, so the loss cannot be assigned to noise alone (the band-limit row below quotes the same arm). The aligner itself holds up (vowel midpoint 97.8% at 20 dB, 97.2% at 10 dB). Same SNR definition as the benchmark, so no margin is added. |
| Same, 11–20 dB (15–20 dB before the revision below, which supersedes this row: breathiness and resonance Not compared there), or the check's SNR (`noise`, voice p95 minus pause floor) < 20 dB | as shipped | **Note** | Inside the validated range above. |
| No SNR at all (no 0.1 s aligned silence and no 0.6 s pause: `pause` inconclusive) | new | **Caveat, all measures**. Provisional | Noise unknown. Rare in a read passage. |
| Level (`level`, "Volume"): loud frames (p95 of 20 ms RMS) | < −60 dBFS | **Fatal**: "Too quiet". Provisional | Outside every tested level: the aligner was tested at LibriSpeech attenuated by 40 dB (98.0% vowel midpoint, `crates/align/README.md`), the quietest real device seen was raw iPhone Safari at −41.2 dBFS (Standard) and −41.7 (Voice Isolation) on this same statistic (`peakDb` = p95 of 20 ms RMS, `spikes/raw-audio/device-results/`; Mac Chrome and Safari −20 to −33), a margin of about 19 dB. The effect on formants below that is unmeasured; the fix (move closer) is cheap. |
| Clipping (`clipping`, "Too loud") | > 0.05% of samples at full scale | **Caveat, all measures**. Provisional | The limit is hand-picked (checks.rs). The aligner survives hard clipping at 25% of peak (97.5% vowel midpoint); the effect on formants and pitch is unmeasured. |
| Voice Isolation signature (`voice-isolation`, "Isolation"): digital zero in the pause spectrum | physical bound (−190 dB) | **Fatal**: "Voice Isolation on". Effect size provisional | Detector is a physical bound, tested on the stored real-device spectra (checks.rs tests). Plan rule from the M0 device test: "The app must detect it and ask for Standard" (plan, M0 results). The filter processes the voice; how much it moves our numbers is unmeasured. |
| Gate in pauses (`gate`, "Sound cut off"): > 50% of pause frames below −90 dBFS | as shipped | **Caveat, all measures**. Provisional | −90 dBFS is near digital silence (physical), the 50% is hand-picked. Signals device noise reduction; effect on measures unmeasured. |
| Noise-reduction fade (`nr-hangover`): floor falls > 12 dB in a pause | as shipped | **Caveat, all measures**. Provisional | Spike-level limit (synthetic margins only, `spikes/raw-audio/README.md`). |
| Browser ignored "no processing" (`settings-ignored`) | as shipped | **Caveat, all measures**. Provisional | Browser defaults low-pass at about 12 kHz, suppress noise and change gain (plan, M0 results); effect on measures unmeasured. |
| Automatic gain (`agc-release`, "Auto volume"): floor rises > 3 dB in a pause | as shipped | **Caveat, weight and breathiness only**; note for pitch and resonance. Provisional | Spike margin thin (3.8 dB against 3 dB). Pitch and resonance are level-free by method (F0 period, LPC shape); weight and breathiness are dB levels. |
| Band limit (`bandlimit`, "High sounds"): edge below 8 kHz, or a native rate under 16 kHz | new split on the reported edge | **Caveat, resonance, weight and breathiness**; pitch counts | The analysis runs at 16 kHz (8 kHz band), so an edge above 8 kHz (Chrome's 12 kHz default) cannot touch it: **note** there. A 3.4 kHz phone band (with 10–20 dB noise) cut the fuse slope to 0.661 (`bench/RESULTS_v3.md`); 4–8 kHz has no evidence (provisional). |
| Mains hum (`hum`) | as shipped | **Note** | Removed from the pitch track: median shift ≤ 0.05 st with the hum removed, up to −30 dBFS, on injected hum in 20 hum-free VCTK speakers (`docs/research/f0-gating-hum.md`). Leaving hum-flagged speakers out does not change the cross-session SDCs (pitch 3.32 vs 3.32 st, resonance 6.70 vs 6.88%, `pitch-sdc-dev-results.md`). 86 of 117 dev speakers have hum. |
| Creaky voice (`creaky`) | as shipped | **Note** | Creaky frames are already left out of the pitch (f0 floor censoring). |
| Steady voice < 2 s (`voice` inconclusive, `MIN_F0_VOICED_S`) | as shipped | Pitch blank (no pitch number, no pitch claim); resonance counts | The corpus and SDC rule (`pitch-sdc-dev-results.md`). |

The sound check before the reading keeps blocking on its own set (`BLOCKING`): unchanged.

## Mockup coverage

Fatal: Didn't match the text, Too short, Too quiet, Too noisy, Voice Isolation on, Not enough speech (`badrec.html?s=text|short|quiet|noise|isolation|speech`). Caveat: result screen (too loud) and the Progress hollow point (`badrec-caveat.html`, `?s=progress`). Not mocked: a caveat that covers one measure only (the card would say which: same pattern, hollow on that card only) and the checks list wording.

## What changes in the app (for the build, after approval)

1. After analysis, compute the outcome from the flags (one pure function next to `assessPassage`; the limits stay in `PASSAGE_LIMITS` and checks.rs).
2. Fatal: the Not saved screen; the take and its numbers are dropped (the "Save this session" path that saves nothing already exists). Same on the mic and file paths; file text detection (`detectPassage`) stays, the mic path gets no text switching.
3. Caveat: stored with the session (`caveat: {reason, measures}`); `reliableChange`, the Progress trend, Home "since your start", goal progress and the weight and breathiness baseline skip the excluded measures, as they skip a different setup today. Progress draws the point hollow.
4. The checks chip and list stay as shipped, with the new labels of outcome.
5. No migration (no real users).

## Not done

- No new measurement: every number is quoted. The provisional rules need a registered study of each problem's effect on pitch and resonance (synthetic degradation of dev takes, then a locked score), which the plan already asks for.
- Real speech in noise below 15 dB, early stops and Voice Isolation were not measured against the gate or the measures.

## Revision after the recording-problems study (2026-12-21, lead decisions; owner answers in `bad-recordings-review-1.md`)

Evidence: `docs/research/recording-problems-results.md` (confirm run 50756398748, scored once; 76 takes, 61 conditions each). It measured how much each simulated problem moves each measure. The owner answered: fatal state built, tag **"Not saved"** (the mockups' "Not counted" is replaced everywhere), softer problems shown as a hollow point with the reason. This section replaces the outcome column of the tables above where they differ. The rule is in code in one place: `app/src/lib/quality.ts` (`assessRecording`), unit-tested row by row (`recordingrule.test.ts`).

Three outcomes now: **Not saved** (nothing stored), **Not compared · reason** (saved; one measure left out of every comparison, trend, baseline and goal; hollow point on Progress), **note** (information in the Recording checks list, counts normally). Pitch is never left out.

| Check | Outcome | Study row it rests on (results table; P95 of the shift) |
|---|---|---|
| Wrong text, fewer than 80% of the words, unmatched audio over 25% (the existing gate; mic path too, no text switching) | **Not saved**: "Too short" when the reader stopped early (`stoppedEarly`: some prefix of the script has at least 80% of its words found and holds at least 80% of all words found), else "Didn't match the text" (until 2026-12-21 the split was garbage over 25%, so another text with little unmatched audio said "Too short · Read to the end") | gate validation quoted above, unchanged; the study's truncation rows (pitch 1.30 st at 1/6 of the text, 20-39 vowels: pitch upper caveat) |
| Too short for the script, no alignment, no vowels | **Not saved**: "Too short" / "Not enough speech" | as shipped |
| Voice over noise (aligner silence) under **11 dB** (15 dB until the rejection-rate study, below) | **Not saved**: "Too noisy" | "SNR < 15 dB": resonance fatal (8.10), breathiness fatal (6.57); pitch (0.16 st) and weight (1.91 dB) stay note |
| Loud frames under -60 dBFS | **Not saved**: "Too quiet" | "Too quiet": breathiness fatal (4.34), resonance caveat (5.75), fatal from -70 dBFS |
| Voice over noise **11**-20 dB | breathiness and resonance **Not compared · Too noisy** | "SNR 15-20 dB": breathiness fatal (4.49), resonance caveat (4.90), pitch and weight note |
| Voice over noise 20 dB and above | nothing left out | "SNR >= 20 dB": breathiness caveat (2.58): **no check can protect breathiness above 20 dB** (the measured SNR cannot tell a clean take from one with 25-30 dB of added noise); stated, not fixed |
| Band edge under 5 kHz | resonance and weight **Not compared · No high sounds** | band-limit: resonance fatal from 4 kHz (13.9), 3.4 kHz (30.9), 5.5 kHz note (1.98). Weight: see the deviation below |
| Browser processing on (`settings-ignored`) | weight **Not compared · Sound processing** | "Browser processing": weight caveat (3.2-3.6 dB), the other measures note |
| Fewer than 20 vowels | resonance **Not compared · Few vowels** | "Vowels used < 20": resonance caveat (5.56); weight not measured at all |
| Voice Isolation signature | breathiness **Not compared · Voice Isolation** (no longer fatal) | the stand-in (DeepFilterNet3): breathiness caveat (1.46), pitch, resonance and weight note. Apple's model was not measured, so the physical detector stays and the effect size stays provisional |
| Clipping, sound cut off, noise-reduction fade, automatic gain, no measurable SNR, band edge 5-8 kHz, hum, creaky voice, low alignment confidence | **note** | clipping, gate, fade, automatic gain, no pauses: note for every measure at every simulated severity (clipping breathiness caveat only at 3%); hum and creak as above |

Deviations from the lead's list, where the study's table decides:
- **Weight and a band edge under 5 kHz.** The table gives weight **note** at 4 kHz (0.84 dB) and 3.4 kHz (1.28 dB); it is fatal (22.8 dB, 8 of 39 lost) only in the 300-3400 Hz phone channel, whose cause is the 300 Hz high-pass as much as the low edge. The checks see only the high edge, so the rule keeps "weight Not compared when the edge is under 5 kHz" as the stand-in for the phone channel (a 5 kHz edge with no low cut is rarer than a phone). It is stricter than the table for a pure low-pass; if the owner prefers the table's reading, weight leaves this row.
- **Pitch upper in the phone channel** (fatal, 20.0 st) is not left out: the app does not show an upper-pitch claim or trend.
- **Too quiet and SNR < 11 dB (15 dB until the rejection-rate revision below, which supersedes this) are Not saved for the whole take**, although pitch and weight hold (note in both rows). This follows the lead's decision (a take that fails on breathiness and resonance is retaken; the fix is cheap) and the owner's answer; the study's take-level reading is that they are fatal only through breathiness and, below the limit, resonance.
- Clipping, gate, fade and automatic gain are notes (the study), which the document above had as caveats.

`badrec.html` now draws the tag as "Not saved" (the PNGs are re-rendered); the text above this section that says "Not counted" is the earlier wording.

## Revision after the rejection-rate study (2026-12-21, registered change)

This revision supersedes the 15 dB limit and the 15-20 dB band wherever the audio-checks table (voice-over-noise rows) and the deviations list above state them: the limit is 11 dB and the per-measure band is 11-20 dB.

Evidence: `docs/research/rejection-rate-results.md` (pre-registered in `prereg-rejection-rate.md`, run 50847234862, scored once): 911 good-faith readings from dev speakers (VCTK mic1 and mic2 on the app's Rainbow text, LibriSpeech dev-clean and dev-other, 516 Common Voice dev speakers on their own devices) through the app's own `analyzeTake`. At 15 dB the rule turned away **6.0%** of honest readings (mean of the class rates; Common Voice 9.1%, VCTK mic2 10.9%), nearly all as "Too noisy"; the registered limit was 2% overall and 5% per class.

The registered change is applied: **voice over noise under 11 dB is Not saved** (`RECORDING_RULE.fatalSnrDb` = 11, the largest whole dB at which the rule passes: 1.3% overall, largest class Common Voice 4.1%), and **from 11 to 20 dB breathiness and resonance are Not compared · Too noisy** (the existing 15-20 dB band, extended down). Pitch and weight count; the recording-problems study measured them as note in the 10-15 dB bin (0.16 st, 1.91 dB). The "Too noisy" screen and its meter are unchanged (its need mark moves with the limit).

Also found, not changed (owner or lead decision): at a 16 kHz file rate the band-limit check flags many studio and home readings as "No high sounds" (resonance Not compared through the band edge in 45-60% and weight in 51-64% of the saved VCTK and LibriSpeech takes, against 5% of the Common Voice takes at their own rate), see the results.


## Owner decision on the band edge (2026-12-21)

A band edge from 5 kHz up shows **nothing** to the user: no problem flag, no "No high sounds" chip or tile, no note, no count on Home. This supersedes the "note" in the Band limit row (edge 5-8 kHz) and the "band edge 5-8 kHz" entry in the note row of the revision table: both are now silent. Only an edge **under 5 kHz** stays a problem (the Bluetooth/microphone copy, and resonance and weight **Not compared · No high sounds**). The threshold is `BAND_PASS_HZ` = 5000 in `app/src/lib/quality.ts`; `shownStatus` applies it for flags, the sound-check chip, the session tiles and so the Home count. The finding itself is still measured and stored. e2e: `flow.spec.ts` (16 kHz fixture, edge 7.5 kHz: nothing shown), `band.spec.ts` (microphone cut at 4 kHz: problem shown).
