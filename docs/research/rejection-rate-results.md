# Results: how often the app turns away an honest reading (2026-12-21)

Pre-registration: `docs/research/prereg-rejection-rate.md` (commit 36a3026, before any take was built). Run **50847234862** (workflow `rejection-rate`, commit 36a3026; all 16 jobs succeeded), scored once by `bench/rejection/score.py`. Outputs (artifact `rejection-score`): `rejection.md` sha256 `a8573eaf5ea0e2954233cf1d3f0a2f8e934eabdfa024ea4a7f390c645e44a440`, `rejection.json` sha256 `00ef0505ce1e52973738bae3a71b1cb5732584fd1efaaa29c92348dda0c027dd`. Common Voice per-take lines are in the private release `cv-rejection` only; everything below is pooled. Common Voice has one take per speaker, so its figures are about people: counts are rounded down to tens ("under 10" below that) and shares are whole percents ("under 5" below 5 %, "over 95" above 95 %), so that no small group can be worked out.

**Data.** 910 good-faith readings (rounded down): VCTK mic1 56 and mic2 55 (dev speakers reading the app's Rainbow text; 10 and 11 speakers lack one of the six sentences and were skipped), LibriSpeech dev-clean 52 takes of 8 speakers and dev-other 232 of 28 (34 s takes of their own chapters), Common Voice 510 dev speakers (one 34 s take each from their largest session, on their own devices). Measured with the app's own `analyzeTake` (`app/src/lib/analysis.ts`, `quality.ts`) in Node with the built WebAssembly, under the rule of commit 28e6cce (voice-over-noise limit 15 dB).

## Outcome
**Fail.** At 15 dB the rule turned away **6.0%** of honest readings (mean of the class rates; limit 2%) and three classes exceeded 5%: VCTK mic2 10.9%, Common Voice 9%, (LibriSpeech dev-other 4.3% and dev-clean 3.8% under). Nearly all of the takes that were not saved failed on voice over noise first; the others are under 10 Common Voice takes with no usable vowels ("Not enough speech"). No take was too quiet and none failed the passage gate alone (under 10 "Too noisy" Common Voice takes also had too few words).

**Registered change, applied** (same commit as this document): the limit goes to **11 dB**, the largest whole dB from 14 to 10 at which the rule passes: overall **1.3%**, largest class Common Voice **under 5%** (VCTK mic2 1.8%, LibriSpeech dev-other 0.4%, the others 0%). From 11 to 20 dB resonance and breathiness are "Not compared · Too noisy"; pitch and weight count. `quality.ts` `RECORDING_RULE.fatalSnrDb` = 11, the noise check's effect line, unit tests (`recordingrule.test.ts`), an e2e take at 13 dB (saved, two measures not compared; `badrec.spec.ts`), `docs/design/bad-recordings.md`.

## Tables (score.py, verbatim)

| Device class | Takes | Speakers | Not saved | 95% interval | quiet | noise | text | short | speech | error |
|---|---|---|---|---|---|---|---|---|---|---|
| VCTK mic1 (studio, omni) | 56 | 56 | 1.8% | 0.0%-5.4% | 0 | 1 | 0 | 0 | 0 | 0 |
| VCTK mic2 (studio, cardioid) | 55 | 55 | 10.9% | 3.6%-20.0% | 0 | 6 | 0 | 0 | 0 | 0 |
| LibriSpeech dev-clean (home) | 52 | 8 | 3.8% | 0.0%-12.5% | 0 | 2 | 0 | 0 | 0 | 0 |
| LibriSpeech dev-other (home) | 232 | 28 | 4.3% | 1.6%-8.0% | 0 | 10 | 0 | 0 | 0 | 0 |
| Common Voice (browser, own devices) | 510 | 510 | 9% | 7%-12% | 0 | 40 | 0 | 0 | under 10 | 0 |
| All takes pooled | 910 | 660 | 7% | 5.4%-9.2% | | | | | | |

Overall (mean of the class rates, classes with at least 20 takes): **6.0%** (limit 2.0%); largest class: **10.9%** (limit 5.0%). **Fail**. Registered change: voice-over-noise limit 15 -> **11 dB** (passes: overall 1.3%, largest class under 5%).

Recount under other voice-over-noise limits (every other fatal reason unchanged):

| Limit (dB) | VCTK mic1 (studio, omni) | VCTK mic2 (studio, cardioid) | LibriSpeech dev-clean (home) | LibriSpeech dev-other (home) | Common Voice (browser, own devices) | Overall |
|---|---|---|---|---|---|---|
| 15 | 1.8% | 10.9% | 3.8% | 4.3% | 9% | 6.0% |
| 14 | 1.8% | 5.5% | 1.9% | 2.6% | 8% | 3.9% |
| 13 | 0.0% | 5.5% | 0.0% | 1.3% | 7% | 2.7% |
| 12 | 0.0% | 3.6% | 0.0% | 0.9% | 5% | 1.9% |
| 11 | 0.0% | 1.8% | 0.0% | 0.4% | under 5% | 1.3% |
| 10 | 0.0% | 1.8% | 0.0% | 0.4% | under 5% | 1.1% |

Voice over noise of the takes (the app's aligner-silence SNR, dB; every take where it was measured):

| Device class | Measured | 10th pct | Median | 90th pct | Under 15 | 15-20 |
|---|---|---|---|---|---|---|
| VCTK mic1 (studio, omni) | 56 of 56 | 17.4 | 21.6 | 25.6 | 1 | 18 |
| VCTK mic2 (studio, cardioid) | 55 of 55 | 15.0 | 22.9 | 28.8 | 6 | 9 |
| LibriSpeech dev-clean (home) | 52 of 52 | 20.6 | 30.2 | 35.8 | 2 | 2 |
| LibriSpeech dev-other (home) | 232 of 232 | 17.0 | 25.1 | 35.9 | 10 | 39 |
| Common Voice (browser, own devices) | 510 of 510 | 15.3 | 26.0 | 35.8 | 40 | 60 |

Not compared, per measure (share of the saved takes; and of all takes, which counts a take that is not saved as not compared too):

| Device class | Saved | resonance (saved / all) | breathiness (saved / all) | weight (saved / all) | Reasons |
|---|---|---|---|---|---|
| VCTK mic1 (studio, omni) | 55 | 81.8% / 82.1% | 32.7% / 33.9% | 63.6% / 64.3% | breathiness noise 18, resonance band 25, resonance few-vowels 2, resonance noise 18, weight band 35 |
| VCTK mic2 (studio, cardioid) | 49 | 67.3% / 70.9% | 18.4% / 27.3% | 51.0% / 56.4% | breathiness noise 9, resonance band 22, resonance few-vowels 2, resonance noise 9, weight band 25 |
| LibriSpeech dev-clean (home) | 50 | 64.0% / 65.4% | 4.0% / 7.7% | 62.0% / 63.5% | breathiness noise 2, resonance band 30, resonance noise 2, weight band 31 |
| LibriSpeech dev-other (home) | 222 | 63.1% / 64.7% | 17.6% / 21.1% | 55.4% / 57.3% | breathiness noise 39, resonance band 101, resonance noise 39, weight band 123 |
| Common Voice (browser, own devices) | 460 | 24% / 31% | 15% / 22% | 5% / 14% | breathiness noise 60, resonance band 20, resonance few-vowels 20, resonance noise 60, weight band 20 |

Wrong-text guard (VCTK mic1 Rainbow readings run as Storm, North Wind and Bakery): **168 of 168 not saved** (100.0%); reasons: noise 3, text 165.

### Follow-up check: the wrong-text guard under the 11 dB rule
Not a re-score and not a locked set: public VCTK development data, run after the result above. The 3 wrong-text runs that stopped at "Too noisy" first all come from one take, the public VCTK mic1 reading of speaker p347 (Rainbow voice over noise 13.4 dB; a limit of 11 dB does not turn it away). That one take was rerun against Storm, North Wind and Bakery with `bench/rejection/assess.mjs`, which now records every fatal reason (`fatals`) for wrong-text runs too, as the pre-registration promised. Under the current rule: Storm, North Wind and Bakery each **not saved, reason "text" only** (words found 39%, 39%, 31%; voice over noise 14.2, 13.3, 13.3 dB, above the limit). Together with the 165 runs already recorded as "text", **168 of 168 wrong-text runs are turned away under the 11 dB rule**. The same take on its own text is saved (13.4 dB; breathiness and resonance not compared, Too noisy).

## Readings
- **Voice over noise is the cause.** The readings sit close to the old limit: 10th percentiles 15.0-20.6 dB in every class (VCTK mic2 15.0, Common Voice 15.3, LibriSpeech dev-other 17.0). A 15 dB limit therefore had to turn away around a tenth of the quieter-room or noisier-microphone readings. The VCTK figures say little about real rooms: the corpus is silence-trimmed, so its readings have no pauses (the pre-registration's own threat) and the aligner's silence is only the trimmed edges; **Common Voice, on real devices in real rooms, decides the limit** (under 5% at 11 dB). 11 dB keeps the readings that the measures can still use for pitch and weight.
- **The passage gate held on real readings**: no honest reading failed it, and all 168 wrong-text runs (VCTK mic1 Rainbow readings run as Storm, North Wind, Bakery) were not saved, 165 as "Didn't match the text", 3 as "Too noisy" first. Those 3 were then checked (see Follow-up check below). None said "Too short": the new split of commit 28e6cce gave the right reason on all 165.
- **Per-measure Not compared is high in the studio and LibriSpeech classes, through the band-limit check**: resonance Not compared through the band edge in 45-60% and weight in 51-64% of their saved takes, mostly "No high sounds" (band edge under 5 kHz), against under 5% (resonance) and 5% (weight) of the Common Voice takes. These takes were built at 16 kHz (the corpora's rate or the study's resampling); the Common Voice takes kept their own rate. A likely cause: at a 16 kHz file rate the check's natural-tilt allowance is only 6.9 dB between 3 kHz and its 6.7 kHz edge (`crates/dsp/src/checks.rs` `band_findings`; 16.4 dB at 48 kHz), so the falling noise floor of a quiet room can pass for a low-pass. Not part of the registered decision; **an owner or lead item** (it affects 16 kHz files and 16 kHz Bluetooth microphones, not the 48 kHz microphone path).
- Breathiness and resonance "Too noisy" (15-20 dB under the old rule): VCTK mic1 33%, LibriSpeech dev-other 18%, Common Voice 15%, VCTK mic2 18%, LibriSpeech dev-clean 4% of saved takes; with the 11 dB limit the takes from 11 to 15 dB join this group (they were not saved before).

## Predictions
| Prediction | Outcome |
|---|---|
| VCTK Not saved 0-3% (both microphones) | mic1 1.8% (hit); mic2 10.9% (missed) |
| VCTK mostly no measurable SNR | missed: measured on every VCTK take (the trimmed edges hold enough silence) |
| Wrong-text guard 100%, nearly all "Didn't match the text" | hit: 168 of 168, 165 "text" |
| LibriSpeech dev-clean 0-3%, dev-other 2-8%, mostly "Too noisy" | dev-clean 3.8% (missed, just); dev-other 4.3% (hit); all "Too noisy" (hit) |
| LibriSpeech SNR median 20-28 dB | dev-other 25.1 (hit); dev-clean 30.2 (missed) |
| Common Voice 8-20%, mostly "Too noisy", then "Too quiet" and the gate | 9%, "Too noisy" (hit); no "Too quiet" and no gate failure (missed) |
| Common Voice SNR median 15-22 dB | 26.0 (missed) |
| The rule fails (70%); the change lowers the limit to 10-13 dB | hit: fails; 11 dB |
| Common Voice still over 5% at 10 dB (50%) | missed: under 5% at 10 dB and at 11 dB |
| Breathiness and resonance Not compared: Common Voice 30-50%, dev-other 15-35%, VCTK under 5% | Common Voice 15% / 24% (missed); dev-other 18% (hit) / 63% (missed, band); VCTK 18-33% / 67-82% (missed) |
| Weight Not compared under 10% everywhere | Common Voice 5% (hit); VCTK and LibriSpeech 51-64% (missed, band) |

## Limits
As registered: corpora, not the app in use (no sound check, browser processing unknown and set off); Common Voice takes are joined clips; VCTK has no real pauses; device classes are corpora and Common Voice mixes devices; the 11 dB limit was chosen on these same dev takes (the registered rule says so; it is not a held-out estimate). No locked set was read.
- The 11 dB limit was fitted to these dev takes; the follow-up check above reran one speaker's take and is not a held-out estimate either.
- The `stoppedEarly` split ("Too short" only when the reader stopped early) was tested on synthetic stops only (cut readings in unit tests and the e2e), never on real readers who stop.
- Common Voice: 510 dev speakers have a take (rounded down); under 10 listed speakers had no session of at least 34 s of usable clips and are not in the figures.
- "Speakers 660" (rounded down) in the pooled row counts a VCTK speaker once per microphone (mic1 and mic2 of one person count twice), so it overstates distinct people by up to 55; the rates and intervals are by take and are not affected, and this run was not re-scored. `score.py` now counts distinct people (VCTK by speaker, not by microphone) for future runs.

**Score files (2026-12-24):** `rejection.md` and `rejection.json` of run 50847234862 are now in the private repository `vocalotl/vocalotl-data`, folder `study-scores/`; the public artifact is deleted, because its unrounded shares gave Common Voice counts under 10.
