# Pre-registration: multi-day noise bands for weight and breathiness, without recruiting (2026-12-21)

Registered and committed before any weight, breathiness, pitch or resonance value of the takes below was measured. Code: `bench/vq_multiday/` (speaker list `pick.py` → `speakers.json`, takes `libri_days.py`, scoring `bands.py`, synthetic test `test_bands.py`), workflow `.github/workflows/vq-multiday.yml` (measures and scores in one dispatch).

## Why
The app's weight (H1\*-H2\*) and breathiness (CPPS, vowels) bands are provisional: 10.9 dB and 2.74 dB (`app/src/lib/voicequality.ts`). They are the Common Voice cross-session SDCs (`voice-quality-comparison-results.md`, confirm phase), which include device changes and so are too wide for the app's case. The same-day bands (3.2 / 2.8 dB, `vq-sameday-results.md`) leave day-to-day change out and were not used ("Lead decision after scoring"). The right band is same setup, different days. The pilot module (a) (`docs/pilot/modules.md`, `prereg-pilot.md`) would measure it on people; the owner asked not to block on recruitment ("We shouldn't block on participant recruitment or testing"). This study uses an open corpus instead.

## Where 10.9 / 2.74 came from, and what is new here
- 10.9 / 2.74: Common Voice, two dated sessions of 12 pooled clips, different sentences, devices mixed (pairs with the same native sample rate gave nearly the same SDCs: 10.68 and 2.66 dB, M). Not LibriSpeech.
- Same-day LibriSpeech: two consecutive stretches of **one** chapter (131 dev/test-subset speakers).
- New here: LibriSpeech readers record each chapter (a LibriVox section) in its own sitting, usually at home on their usual microphone. **Different chapters of one reader stand in for different days on the same setup.** This has not been measured.

## Other open multi-session corpora (checked 2026-12-21)
| Corpus | Same device, several days? | Usable now? |
|---|---|---|
| **MOBIO** (Idiap; 150 people, 12 sessions 2008-2010, one Nokia N93i phone, read set speech + free speech) | yes, and a phone | **not without the owner**: Zenodo EULA, non-commercial research only (acceptable), but the request must come from an authorised signatory with a permanent position at an organisation, with an institutional email. Owner decision. |
| mPower (Sage Bionetworks; daily held "aaah" on iPhone) | yes | no: Synapse controlled access (certified user, public data-use statement); held vowel, not reading |
| Bridge2AI-Voice (PhysioNet) | no (one session per visit, clinic) | restricted access |
| RedDots (62 speakers, weekly phone sessions) | yes | phrases of 2-3 s: far below the app's 150 weight / 1000 CPPS frames; no open licence found |
| RSR2015 (A*STAR) | partly | paid licence; short phrases |
| EARS, Speech Accent Archive | one session | locked whole-dataset tests; never read |
| VCTK | one session | already used (same-day) |
| HiFi-TTS, MLS, LibriLight, LibriTTS | LibriVox, as LibriSpeech | not used (same readers under other ids; `datasets.md`) |
| Common Voice, one device fingerprint | yes | needs the private tables and a new private pass (later work; the native-rate proxy already gave no narrower band) |

## Data
- **LibriSpeech train-clean-360 and train-other-500** (CC BY 4.0; audio from the Hugging Face parquet copy, the same files). Speakers in M3 dev folds 0-4 of `data/splits/m3_speakers.json` (sha256 `92f19217…aba628`), not `test`, not `excluded`, and in **no list**: not named in any JSON under `bench/real/` (all locked test lists and the M3b dev list), `bench/live/speakers.json`, `bench/m3/test4_base_voices.json`, `data/validation/exclusions.json` (any quoted number there counts; conservative). train-clean-100 is outside the split (the aligner trained on it). With at least 2 chapters in their subset: **1,229 speakers, 3,324 chapters** (CHAPTERS.TXT of the OpenSLR raw-metadata release, sha256 `2e9db25c…6f25306`).
- Chapters with at least 4 listed: **154 speakers (F 72, M 82)**: train-clean-360 F 18, M 26; train-other-500 F 54, M 56. Speakers with 2 or 3 chapters: 1,075.
- None of these speakers was in the same-day study (dev/test subsets) or the live-resonance study. Earlier use: the dev-fold speakers' pooled 12-file cue lines entered the M3 gender fit and, as LibriSpeech reference distributions, the corpus-shift check of the voice-quality comparison (between-speaker only). No within-speaker change of weight or breathiness was ever computed on them.
- **Take** of a chapter: its utterances in id (reading) order from the first until at least 34 s (as the same-day study, about one Rainbow read); a chapter with less is skipped (counted). Pooled with 0.5 s gaps by `vocalotl-cues --scale-method 2` at the registration commit, as the app's pipeline.
- **Day order**: ascending LibriVox chapter id. Section ids follow the book's sections, not the recording dates, which LibriSpeech does not have. Order matters only for drift (mean e).
- Nothing was measured before registration. A manifest-only smoke run (one parquet file, 12 speakers) checked that takes are built; no cue was computed.

## Measures and usable readings (the app's rules, `bench/vq_sameday/analyze.py` `value`)
- Weight `dsp.weight.h1h2_star_db`: finite, `n_frames_corrected` ≥ 150, a tracked pitch. Breathiness `dsp.weight.cpps_praat_vowels_db`: finite, `cpps_praat_vowels_frames` ≥ 1000.
- Pitch (report only): `cues.f0g_median_st_re100`, ≥ 200 uncensored frames. Resonance (report only): 100·ln `cues.scale`.

## Statistic (as the app compares, `voicequality.ts`; `prereg-pilot.md` module a)
- Per speaker and measure, the usable readings in day order (an unusable take is skipped, as the app skips a quiet recording). Baseline = mean of the first 3. **e = reading 4 − baseline.** Weight and breathiness: e is dropped (counted) if reading 4's pitch is more than 3.8 st from the baseline pitch (mean of the baseline takes' pitch in st), as `VQ_F0_RANGE_ST`.
- **band = 1.96·SD(e)**; speaker bootstrap, 2,000 draws, percentile 95%, seed 20261221. Cells: all speakers (the app does not know sex), F, M, and sex × subset.
- Secondary (report): pair d = reading 2 − reading 1 (same gate), SDC = 1.96·SD(d), over all speakers with 2+ chapters, and its baseline-of-3 equivalent SDC·√(2/3); day 5 − baseline; e for speakers whose 4 chapters are one LibriVox project vs. more than one; robust band (1.96·1.4826·MAD); mean e (drift); 95th percentile of |e|; share of |e| above the current band.
- **Scorable**: at least 30 values of e.

## Decision rule (weight and breathiness separately)
1. If the all-speaker cell is not scorable: no change; 10.9 / 2.74 stay, provisional.
2. If, in either sex, the multi-day pair SDC is not larger than the same-day LibriSpeech pair SDC (weight F 2.73, M 2.28; breathiness F 1.63, M 2.21 dB): no change, provisional. Chapters that vary no more than one sitting do not show that they carry day-to-day change, which is the reason the same-day band was rejected.
3. Otherwise **`VQ_BAND_DB` = B = the largest upper 95% end of the band over the scorable cells all, F and M, rounded up to 0.1 dB**, in either direction (this is the question the band answers). It ships provisional unless rule 4 holds.
4. **"Provisional" is dropped** if, in addition, F and M are each scorable and, in each sex, the pair SDCs of train-clean-360 and train-other-500 are each from at least 30 pairs and within 1.5x of each other (cleaner and noisier home recordings agree, so the band is not strongly setup-dependent).
5. Nothing else changes: card design and states, baseline of 3, pitch gate, wording other than the band numbers and the provisional sentence. Pitch and resonance thresholds (`change.ts`) are not changed. If pilot module (a) runs later, its registered result replaces this one.

## Predictions
- Usable: weight takes suppressed 10-25%, CPPS under 3%; e values for weight 70-120 (all), breathiness 120-150. Pitch-gated under 5%.
- Weight: multi-day pair SDC 3-5 dB (above same-day in both sexes); band 2.5-4.5 dB; **B 3.0-5.0 dB**.
- Breathiness: pair SDC 1.8-3.0 dB; band 1.5-2.5 dB; **B 1.9-3.0 dB**.
- Rule 2 passes for weight (70%) and for breathiness (55%). Rule 4 (provisional dropped): 40% per measure.
- train-other-500 noisier than train-clean-360. One-project band smaller than mixed-project band. Mean e within ±0.5 dB.
- Pitch band 1.5-3 st; resonance 3.5-6%.
Missed predictions are reported as missed.

## Threats
- No phone, no browser: home audiobook microphones, often edited (noise reduction, normalisation). Phone processing can add day-to-day noise. The band is said to be from audiobook readers where it is explained.
- Day proxy: chapters may be recorded on one day; the dates are unknown. Rule 2 guards against chapters that behave like one sitting.
- Setup proxy: a reader can change microphone or room between chapters, more so between projects. That widens the band (conservative); the one-project split shows its size.
- Different text every chapter (the app reads one passage): wider (conservative).
- Readers are practised narrators, not trainees; a trainee's everyday voice may vary more.
- 154 speakers with 4 chapters; suppression can push a sex cell below 30 (then the all-speaker cell decides alone, rule 3, and rule 4 fails).

## Reported
Aggregates only in `docs/research/vq-multiday-results.md`: the tables of `bands.py`, the counts, the decision, predictions next to outcomes, workflow run id and output hashes. Scored once, in the workflow's `bands` job.
