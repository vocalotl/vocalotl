# vocalotl: project plan

Status: first agreed with the owner on 2026-12-11; product scope, licence and privacy updated by the owner on 2026-12-13 (section "Owner decisions"). Built as of 2026-12-18: the measurement core, aligner, recording flow, four reading passages, main screens, goals (M4b), live pitch and three drills (M4c), the optional perception estimate (M3c), weight and breathiness against the user's own baseline, and the registered progress claims. Drive sync is built but off in the public build. The table below is the public status.

## Goal

Vocalotl is a free, open-source voice training and analysis project, built by trans people (naming any contributor stays voluntary) for anyone exploring their voice. Users choose the sound they want, hear relevant examples, measure what changes and see how much confidence each result deserves. Any goal is supported: feminine, masculine, androgynous, a custom mix, or no target at all. Training never requires a gender label.

Trust comes from inspectable software, analysis on the user's device, plainly stated limits, and a free core with no paywalls, ads or tracking.

## What exists, what is experimental, what is planned

Each capability is in exactly one column; a release note links its source revision, method version and validation report.

| Available now                                                                                                                                                                            | Experimental (built, shown with an Experimental badge or not shown)                                                                                                                                                                                                                                                                                                 | Planned                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed-passage check-in (Rainbow, North Wind, Bakery, Storm) with a recording check (level, clipping, noise, gating, band limit, hum)                                                     | Perceived-gender estimate (M3c, frozen M3 core model): optional, hideable for good, qualitative words only, Experimental cues marked; `#/perception`, `#/perception/evidence`                                                                                                                                                                                       | Live resonance: without vowel labels did not pass (2026-12-18, 2026-12-21); with live vowel labels passed at a 10 s window (2026-12-22, `docs/research/live-vowels-results.md`); dots built on Live and hidden (noise still shifts them, `docs/research/live-breath5-results.md`) |
| Pitch: median, upper range, variability, with intervals; pitch statistics gated to speech                                                                                                | Weight (H1\*-H2\*) and breathiness (CPPS): change against the user's own same-setup baseline only (session card and Progress charts); noise bands 5.0 dB (weight) and 2.6 dB (breathiness), multi-day bands from LibriSpeech readers with chapters as days (`docs/research/vq-multiday-results.md`; home microphones, not phones); never compared with other voices | Optional Drive sync on the public site (built, off: `VITE_CLOUD_STORAGE=1`; owner test with real Google pending)                                                                                                                                                                  |
| Resonance scale `s` with interval (method 2, `fuse`; `bench/RESULTS_v3.md`), shown as a percentage                                                                                       | CPPS second implementation, /s/ spectral peak and vowel-space cues (`crates/dsp/src/cues.rs`); not in the app                                                                                                                                                                                                                                                       | Multi-session progress alerts (not scorable yet)                                                                                                                                                                                                                                  |
| Progress claims (Progress, Home, Session): a change counts only above 3.8 st (pitch) or 7.6 % (resonance) and the reading uncertainty; different microphone, setup or text: not compared | HSTW resonance candidate (not adopted, `bench/RESULTS_v3.md`)                                                                                                                                                                                                                                                                                                       | Highlighting the sentence being read (live tracking, two rounds 2026-12-21: not good enough yet; round 2 misses only going back to a very short sentence, `docs/research/live-tracking-round2-results.md`)                                                                        |
| Goals (M4b): five starting points, an aim per part, favourite voices, start session; label-free map view (Gender labels chip), list view                                                 | Aligner and measures validated on open corpora only; accuracy on other devices and on trans and non-binary voices not established                                                                                                                                                                                                                                   | After Release 1: blind A/B, several profiles, next-step suggestions, research studies                                                                                                                                                                                             |
| Live pitch practice (`#/practice/live`, user range, nothing stored) and three guided drills (pitch, resonance, both; no live resonance)                                                  |                                                                                                                                                                                                                                                                                                                                                                     |                                                                                                                                                                                                                                                                                   |
| Map of reference voices, nearest voices with playback; session history, export/import, full reset; recordings not kept unless chosen                                                     |                                                                                                                                                                                                                                                                                                                                                                     |                                                                                                                                                                                                                                                                                   |

The app makes no claim that its measures beat any other tool. Comparisons with other tools are not published.

## Owner decisions (2026-12-13)

- **Licence:** original software under MIT (root `LICENSE`, OSI text verbatim, "Copyright (c) 2026 Vocalotl contributors", confirmed by the owner). Third-party data, model weights, fonts, fixtures and clips keep their own licences, listed in `ATTRIBUTION.md`; models trained on non-commercial data stay in separately licensed files.
- **Priorities:** privacy, measurement accuracy, breadth of measures, support for every voice goal including androgyny.
- **Storage:** analysis runs on the device. Recordings are temporary by default (mockups for the storage screens are in progress) unless the user chooses to save one and chooses where (this browser, their own cloud account, or both). Measurement history is a separate, visible choice. Vocalotl keeps no server copy.
- **Sync:** optional, off by default, at Release 1. Data goes directly from the browser to the user's own cloud account, without app-level encryption (owner decision 2026-12-15); Google Drive's application data folder first. The app stays fully usable without an account.
- **Research participation:** voluntary, separate from storage and sync, and a future invitation only. Microphone access, local saving and sync never authorise research use.
- **Release 1 scope:** check-in, comparison, progress, live practice, a first set of guided drills, and an optional perceived-gender estimate with a visible disclaimer (section "Release 1"). A new listener study is not a launch dependency.
- **Hosting:** GitHub Pages; no domain purchase.
- **Comparisons with other tools** stay internal; no public leaderboard or superiority claims.

## Scope of Release 1

- English read speech with a known passage (the Rainbow Passage) is the validated task for precision measurement; every goal type works within it.
- No server. A static site on GitHub Pages. History in IndexedDB with export and import; optional sync (above).
- No collection of listener ratings and no user-contributed voices.

## Known pitfalls in voice measurement (why the method looks the way it does)

- LPC formant estimates are pulled towards harmonics at high F0 (Shadle et al. 2016; Alku et al. 2013), so raising pitch can change a resonance reading by itself.
- A single fixed formant ceiling, or one chosen from an assumed gender, biases the scale estimate (M1 results below).
- Vowel choice gets mixed up with vocal-tract size unless vowel identity is known.
- Devices and rooms shift measures, voice-quality measures most (Jannetts et al. 2019; Penney et al. 2021).
- A reading without an uncertainty cannot say whether a change is real.
- Classifiers trained on binary corpus labels extrapolate unpredictably on trans voices (Netzorg et al. 2024; Doukhan et al. 2023).

## 1. Measurement core

Every measure carries an uncertainty.

### Pitch (F0)

- Tracker from the YIN/pYIN family, or a small neural tracker.
- Reported: median, upper range (90th percentile, in semitones) and variability.
- Reason: Gelfer & Schofield 2000 found the upper F0 limit predicted femininity ratings.

### Resonance

- One speaker-level vocal-tract scale `s`, pooled over every aligned vowel of the passage.
- Model: `log F_ijv = log s + log mu_i(v) + e`, fitted over F1 to F3, where `mu_i(v)` is the norm for formant `i` in vowel `v`.
  - Robust (Huber) weights come from the per-frame variances of a Kalman tracker (KARMA, Mehta et al. 2012).
  - Under uniform scaling of formants, `s` is the maximum-likelihood speaker parameter. It is equivalent to ΔF, i.e. apparent vocal-tract length (Reby & McComb 2003; Nearey log-mean).
  - Reported with a bootstrap confidence interval over vowel tokens.
- F2 is also reported on its own, normalised per vowel. Leung et al. 2021 and Kawitzky & McAllister 2020 single out F2.
- Forced alignment against the known text gives vowel identity, so vowel choice is not read as size.
- The formant ceiling is chosen per speaker from a grid (4500 to 6500 Hz) by how smooth the tracks are and how well the model fits (Fast Track, Barreda 2021). It is never chosen from an assumed gender.
- Frames above 200 Hz F0 use estimators suited to high pitch: weighted LP (Alku 2013) or discrete all-pole modelling.
- Pooling across intonation means the harmonics sample the vocal-tract envelope at different frequencies, which reduces the high-F0 bias.

### Weight

- Measures: H1\*–H2\* (with Iseli/Alwan corrections), CPPS and H1–A3.
- Shown only as change against the user's own baseline on the same device. Phones bias these measures (Jannetts et al. 2019), and a fixed device response cancels in a difference.

### Articulation and intonation cues

- Spectral peak of /s/, vowel-space spread, and the pitch range and variability above.

### Input quality

- Ask the browser for unprocessed audio: `getUserMedia` with echoCancellation, noiseSuppression and autoGainControl all set to false.
- Estimate signal-to-noise ratio and reverberation from pauses and sound decay.
- Flag poor input or refuse it; never report a confident number from bad audio.

### Live mode

- Downsample to about 11 kHz; LPC of order 12–14; 25 ms frames with a 10 ms hop; processing in an AudioWorklet with WASM.
- Live displays: F0 and per-vowel F2. Speaker-level scores come from each finished utterance.
- Candidate design; gated by M4c's live validation.

## 2. Gender prediction (the most important part)

The design was chosen with the owner on 2026-12-11. It uses no listener-rated data of our own.

### Core model: Bayesian ideal listener

- Fit the joint distribution of the cues for each self-reported gender, on thousands of speakers from open read-speech datasets (LibriSpeech, VCTK, Common Voice), measured with our own pipeline.
- Cues: F0 median, upper range and variability; `s`; normalised F2; the /s/ spectral peak; vowel-space spread.
  - Voice quality (weight, breathiness, creak) is left out of the v1 posterior (`docs/research/voice-quality.md`). Two reasons:
    - Its perceptual effect is weak: in Zhang et al. 2022, the F0 coefficient was 0.753 against 0.114 for H1–H2.
    - Devices distort it in ways a same-device baseline does not cancel.
  - Voice quality enters the posterior only if a pre-registered ablation lowers held-out log loss without hurting calibration.
- Prediction: the posterior P(female | cues) and P(male | cues), with an uncertainty range. Shown to users only as described in M3c.
- The model also reports how typical the voice is (its density under each gender's distribution). If a voice is unusual for both genders, it shows "less certain" instead of a confident number.
- Why this method:
  - Studies suggest listeners judge a voice against learned population statistics, so the pitch × resonance interaction they found should come out of the model without being added by hand. Pernet & Belin 2012 found formants matter most when F0 is ambiguous; Gelfer & Bennett 2013 located that ambiguous zone at 145 to 165 Hz.
  - Every input is a cue the user can train, and the map can draw the same distributions the model uses.

### Challenger: neural model

- A neural model trained on the same data and labels, using speaker embeddings or a small fine-tuned wav2vec-class model.
- It can capture cues the core leaves out, but it risks learning cues that are imperceptible, untrainable or tied to one dataset. It also extrapolates unpredictably on trans voices (Netzorg et al. 2024; Doukhan et al. 2023).
- It ships only if it clearly beats the core on the tests below. Even then the core's cues still drive the feedback.

### Evaluation (honest: never score on data used to fit or select)

1. **Holdout of the training data.**
   - Speakers are disjoint from training, and one whole dataset is held out, which also tests a change of device and room.
   - Metrics: calibration (reliability, interval coverage), log loss and per-group error.
2. **Re-runs of published perception experiments.**
   - Resynthesise open-dataset voices as each paper describes and compare the predictions with the published listener results:
     - Hillenbrand & Clark 2009: joint F0 and formant shifts changed perceived sex in about 82% of cases; single shifts mostly failed.
     - Gelfer & Bennett 2013: the ambiguous zone and the asymmetry between male and female speakers.
     - Skuk & Schweinberger 2014: the cue ranking F0 > formants > spectrum level.
   - Both models are scored on these.
3. **Published per-speaker trans voice data.**
   - Gelfer & Schofield 2000 and Dahl & Mahler 2020 tabulate acoustic measures next to ratings.
   - Only the core model can be scored here, since the papers give measures, not audio. Their measurement methods differ from ours, so this is noted as a caveat.

Rules:

- Model choices and settings are made on the development split only. Tests 2 and 3 are never used for tuning.
- Every test is scored once per model change and reported as it comes out.
- The test expectations are written down (pre-registered) before the tests are run.

The full texts of these studies have not been retrieved yet. Extracting their tables is part of milestone M3.

### Datasets and splits (decided 2026-12-12)

Source: `docs/research/datasets.md`.

- **Fit pool** (5 speaker-disjoint dev folds, plus one locked 15% test fold per corpus):
  - LibriSpeech, except train-clean-100, which trained the aligner;
  - VCTK;
  - Common Voice English: speakers who chose female_feminine or male_masculine, with at least 60 s of speech.
- **The 172 speakers already used** to choose the measurement method stay in the fit pool and are excluded from every locked test.
- **Label noise:** LibriSpeech gender labels were assigned by the corpus authors, and about 1.5% disagree with the LibriTTS-P listeners. A per-corpus label-flip term models this. A sensitivity fit without the disputed speakers is reported.
- **Locked whole-dataset tests, untouched so far:**
  - EARS: 107 speakers reading the Rainbow Passage.
  - The Speech Accent Archive: test use only.
  - The LibriTTS-P listener scores give a graded perception check on the locked LibriSpeech fold.
- **Trans and non-binary speakers** (PTMV, the Common Voice categories, EARS):
  - They are left out of the female and male class densities, and included in the all-speaker typicality density.
  - Evaluation is descriptive and pre-registered, reported only for groups of at least 5 speakers.
- **Licences:** non-commercial licences are accepted because the project is non-commercial (owner decision of 2026-12-12 on GTSinger).
  - EARS clips may appear as reference voices only after its test has been scored.
  - The Speech Accent Archive and PTMV are used for evaluation only.
- **Neural challenger:** frozen speaker embeddings plus a small head, because free runners have no GPU.

## 3. Map and reference voices

- A 2D map (pitch × resonance scale) showing the user, the predicted perception range, and reference voices from the open datasets (self-reported gender, licences checked).
- "Voices similar to yours" are the user's nearest neighbours on the map, and can be played. Common Voice speakers are never playable (Mozilla Data Collective terms, `data/clips/README.md`); reference clips are LibriSpeech and VCTK (EARS after its test).
- The map can show each gender's distribution as the core model sees it.
- **Map dimensions tested (2026-12-21)** (`docs/research/prereg-map-dimensions.md`, `docs/research/map-dimensions-results.md`): pitch × resonance is stable across Common Voice sessions (R 0.82 F, 0.77 M; devices not tested) and meets the corpus-shift rule, so it stays the map. The full model cue space places like-sounding voices closer (speaker-embedding similarity +0.025 in LibriSpeech) but one session's position in it is not stable (R 0.52 / 0.53), so it is not drawn as distance; the model's gender direction alone is stable (ICC 0.87 / 0.81). No other measure (speaking rate, creak, /s/ centre of gravity, hull area) qualifies. Round 2 (`docs/research/prereg-map-dimensions-2.md`, `docs/research/map-dimensions-2-results.md`): averaging 2-3 sessions; the 4-cue model space without the /s/ peak passes in men from 3 sessions (R 0.74) but women cannot be scored (19 with 4 sessions), so the map stays pitch × resonance until there are 60+ women with 4 sessions; the model space's similarity advantage is partly recording channel.

## 4. Guidance

- **Hear-it-shifted demos:** dropped (owner, 2026-12-15). The app never plays the user's voice back with altered pitch or resonance.
- **Next-step suggestion (after Release 1; opt-in):** applies only to users who chose a direction and ranks cues by how much each moves the prediction for the least change, never by distance from a label. Each suggestion links to an exercise.
- **Exercise library:** pitch glides, F2/resonance vowel drills and weight drills, with live meters and targets the user sets. Exercises work for every goal type (M4b).
- **Progress history:** sessions on the same device, compared with the user's own baseline.

### Targets and progress: what training can achieve

Source: `docs/research/resonance-trainability.md`.

- **Realistic magnitudes:**
  - The adult male/female gap in formant spacing is 15–18%.
  - Untrained voluntary shifts are 2–5% in each direction.
  - About 10 weeks of training gives roughly +5% in read speech, kept at 1 year.
  - Testosterone changes formants a little and inconsistently.
  - Targets are therefore personal and relative, not a cis female or male band.
- **Show what a change is worth:** how much a given change in `s` (for example +3%) would move the prediction at the user's current pitch.
- **Keep F2 per vowel next to `s`:** training moves open and back vowels far more than /i/, which the speaker-level scale hides.
- **Range exercise ("smallest to largest"):**
  - Words heed, who'd, hod and had, each in neutral, small and large versions.
  - Every token at one fixed pitch; tokens more than 1 semitone off are rejected.
  - Repeated on a second day.
  - No validated protocol exists, so the exercise is validated on fresh data.
- **Progress display:**
  - Show a change only when it is larger than the smallest change detectable between repeat recordings.
  - Show F0 on the same timeline.
  - Flag sessions where F0 rose by more than about 2 semitones. Formant estimates read high at higher F0, so a pitch rise can masquerade as a resonance gain.
- **Framing:**
  - Progress is the share of the user's own range they use in everyday speech.
  - Say plainly that anatomy sets part of the gap, and that pitch carries more weight in perception.
- **Strain:** warn when raised-larynx effort is sustained. A high larynx is associated with muscle tension dysphonia; this is an association only, with no injury data.

### Voice quality: weight, falsetto, roughness

Source: `docs/research/voice-quality.md`.

**Measures**

- **Weight:**
  - Main measure: H1\*–H2\* with the Iseli–Alwan correction.
  - Second tilt measure: H2\*–H4\*.
  - Noise and periodicity: CPPS.
  - One tilt number cannot separate heavy versus light (fold thickness) from pressed versus breathy (adduction).
  - Glottal-flow measures (IAIF, NAQ) stay research-only.
- **What makes a voice sound unnatural ("falsetto-like"), not falsetto itself:**
  - Owner, 2026-12-12: being near the break is not a problem. Training often works in the in-between voice near the break on purpose, so the app never warns about proximity to it.
  - The target is the qualities that make falsetto sound odd in speech:
    - a thin sound, with a steep tilt and weak upper harmonics (H1\*–H2\*, H2\*–H4\*);
    - breathiness from incomplete closure (CPPS);
    - a high pitch over a dark resonance (pitch–resonance mismatch);
    - flat intonation and weak dynamics (F0 variability, level range);
    - instability.
  - Approach: an **atypicality score**, the joint density of these cues under the distribution of natural speech from all speakers, extending the core model's "unusual for both genders" flag.
    - Each cue's contribution is shown, so the user sees which one makes the voice sound odd.
    - Atypical is not the same as wrong, so it is shown as information, never as a warning.
    - The quality cues are compared at matched F0 against the user's baseline.
  - Deferred to a later version unless found useful:
    - a dedicated speech-range falsetto detector;
    - the register-map glide. It could find the break and train a per-user discriminant from change points in F0 and tilt; if built, it only shows where the break is.
- **Creak and roughness:**
  - A creak detector: Kane–Drugman plus Ishi features in a small MLP.
  - Creak frames are masked out of the F0 and weight statistics. Today creak pulls the F0 median down: the tracker floor is 60 Hz.
  - CPPS, the subharmonic-to-harmonic ratio and F0 irregularity replace jitter and shimmer.

**Status of the weight measures (2026-12-12, `crates/dsp`, commit 8b66802)**

- The Iseli–Alwan correction is accurate with true formants: worst error 0.18 dB, against 24 dB uncorrected.
- With the crate's own formant tracker it meets 1 dB only at F0 100 Hz. Worst errors are 4–10 dB at 150–300 Hz, from spurious wide poles and biased LP bandwidths.
- Decision:
  - Keep the measure.
  - Attach an empirical uncertainty per F0 band, measured on a fresh synthetic set.
  - Revisit together with formant-tracker improvements.
  - Weight is feedback only and is not in the gender model, so this is lower priority.
- CPPS matches Praat within 0.03 dB median.
  - Default fit: Praat's fast "Robust" (about 0.5 s per 15 s of audio). It sits about 0.6 dB below Praat's slower default, which does not matter for same-device baseline comparisons.
  - Comparisons with published clinical CPPS values need the slow fit (`cpps_fit: "slow"`).

**Comparisons**

- Each measure is compared only against the user's own baseline, at matched F0 and loudness.
- Device differences are mostly signal-dependent slopes (Penney et al. 2021), so a same-device baseline alone does not cancel them.
- Fit a per-session regression of each measure on F0, level and vowel, and compare at matched F0. This remedy still needs validating.

**In the app**

- Live meters:
  - F0;
  - weight at matched F0;
  - a creak light.
- Per-utterance readouts with confidence intervals.
- Warnings:
  - They come from a fixed "voice check" plus self-report.
  - They key on irregularity, never on CPPS alone, so deliberate breathiness raises no alarm.
  - Changes that persist for 4 weeks lead to "see a voice professional" (AAO-HNS guideline, Stachler 2018). The app never diagnoses.

**Data**

- Training and development: VocalSet and the Saarbrücken Voice Database (both CC BY 4.0).
- Locked test: PVQD (CC BY 4.0, clinician ratings).
- GTSinger (falsetto labels; CC BY-NC-SA) is approved by the owner (2026-12-12) because vocalotl will not be commercialised.
  - Any model trained on GTSinger is attributed, and released under CC BY-NC-SA in case it counts as an adaptation.
  - Keep such models in a separate, clearly licensed file, so the rest of the app is unaffected.
- No openly licensed creak-labelled English speech corpus exists, so we annotate a fresh one.

## 5. Validation of the measurements (no listener data needed)

- **Synthetic vowels:** vowels with known vocal-tract length, generated with an articulatory synthesiser (VocalTractLab), with F0 from 100 to 350 Hz. Estimator error and bias are measured per F0 band.
- **Hand-labelled data:** the VTR-Formants database, plus a small hand-labelled set of high-F0 voices.
- **Baselines:** Praat defaults and a fixed-ceiling LPC baseline, run on the same inputs.
- **Device tests:** the same speech recorded on several phones and laptops, to measure how far readings shift between devices.

## Milestones

- **M0, spikes:**
  - forced alignment in the browser (the main technical risk);
  - a benchmark of formant estimators on synthetic vowels;
  - a check of which browsers really give unprocessed audio.
- **M0 results (2026-12-11):**
  - **Alignment:** a custom Rust WASM aligner (0.49M-parameter CNN plus HMM Viterbi; 0.55 MB download) beat wav2vec2 run through ONNX.
    - Accuracy: 87.5% of boundaries within 20 ms and 97.9% of vowel midpoints in the right vowel, against 68.4% and 94.9%.
    - Speed: about 0.6 s to align 60 s of speech, against about 40 s.
    - The reference is MFA, not hand labels, and it favours the custom model, which was trained on MFA labels. Only clean audiobook speech was tested.
    - Code and results: `spikes/alignment/`.
  - **Formants, synthetic:** a per-speaker ceiling beats fixed 5000/5500 Hz ceilings (scale RMSE 1.4–1.7% against 3.2–5.4%). Per-frame error grows with F0. The ranking among SWLP, AME, DAP and Burg with a selected ceiling is within noise. See `spikes/formants/`.
  - **Formants, real voices** (VCTK, LibriSpeech; consistency checks):
    - DAP (order 10) with a selected ceiling is the weak favourite: test-retest ICC 0.97 on VCTK and 0.93 on LibriSpeech.
    - The two microphones agree within about 1% for every estimator.
    - On LibriSpeech the scale estimate rises slightly with F0 (log-log slope 0.05–0.07).
    - Fixed ceilings were as consistent as the selected ones, or more. Consistency cannot detect a consistent bias, but the current ceiling-selection criterion is noisy.
    - VTR-Formants is unusable: it needs the licensed TIMIT audio. See `spikes/formants-real/`.
  - **Unprocessed audio:** desktop Chromium honours the constraints. A test page is live at https://bingsubandit.github.io/scratch-pages/vocalotl/mic-test/. Device results so far (2026-12-12, `spikes/raw-audio/device-results/`):
    - **Raw capture is honoured** on Mac Chrome 158, Mac Safari 26.6 and iPhone Safari (iOS 18.7, Mic Mode Standard): full band, no gating, no flattening. The browser defaults process the audio in every case: Chrome low-passes at about 12 kHz and suppresses noise; Safari's echo-cancel path changes the gain.
    - **iPhone Mic Mode Voice Isolation processes even the raw capture,** invisibly to the page. Its signature: digital zero above about 15 kHz and a floor about 20 dB lower. The app must detect it and ask for Standard. Wide Spectrum is greyed out for Safari.
    - **macOS Mic Mode does not reach a raw Chrome capture** (assumption accepted by the owner).
    - **Raw iPhone levels are low** (voice peak about -41 dBFS), so the app needs a level check.
    - **Still to test:** Bluetooth earbuds, Android.
  - **Decision (owner, 2026-12-12): check every recording, never trust a device list.** What reaches the app depends on the mic, the room, the OS mode and the browser, so the device results above are evidence for the checks, not a support list.
    - **Before the first reading of each session, a short audio check:** a few seconds of silence plus a sustained vowel.
    - **The same checks run on every recording afterwards:**
      - level and clipping;
      - noise floor and signal-to-noise ratio;
      - gating, where the silence drops out;
      - automatic gain, where loudness is flattened or the floor pumps;
      - band limits and low-pass;
      - the Voice Isolation signature.
    - **Each problem gets a plain-language fix,** for example "hold the phone closer", "switch Mic Mode to Standard", "a quieter room would help" or "this headset limits the sound".
    - **Each check's effect on the measurements is stated,** and readings from a flagged recording carry that warning or wider uncertainty.
    - The detectors start from the mic test page's code and move into `crates/dsp` with tests. The thresholds are derived from how much each problem shifts resonance, pitch and weight in the benchmark, not hand-picked.
- **M1:** measurement core plus the measurement validation report (section 5).
  - Provisional estimator: DAP with a per-speaker ceiling.
  - **M1 estimator result (2026-12-12).** See `bench/RESULTS_v2.md`; it was pre-registered in `bench/PREREGISTRATION_v2.md` before scoring.
    - Chosen by the pre-registered rule:
      - DAP order 10;
      - the M0 fit criterion, averaged over the ceiling grid with pseudo-likelihood weights;
      - all vowels;
      - the bootstrap interval inflated by a factor of 1.95, fitted on dev.
    - Synthetic test (VocalTractLab, 120 speakers):
      - slope 0.92 (ideal 1), RMSE 0.037 in log scale;
      - inflated 95% interval coverage 0.94.
      - Fixed ceilings (Praat default): slope 0.11–0.37, RMSE 0.076–0.098.
    - Real test (LibriSpeech test-other, 30 speakers): within-sex ICC 0.96.
    - WORLD envelope warps are recovered (0.90 reads as 0.913, 1.10 as 1.099). F0 shifts move the estimate by at most 1.8%.
    - **Product constraint:**
      - The smallest detectable change is about 3.0% for one Rainbow reading and about 2.1% for two.
      - The mean training effect is about 5% over 10 weeks (trainability research).
      - So sessions record two readings, or progress is shown as a trend across sessions.
    - Methods not chosen:
      - Method A (ceiling proportional to s) is dropped: its fixed-point iteration is unstable under intonation and voice-quality variation.
      - "Drop close vowels" was more accurate on test (RMSE 0.019) but missed the pre-registered consistency margin on dev. It can compete again only on fresh test data.
  - M1 starts with three tasks:
    1. a sound ceiling-selection method, and a realistic (articulatory-synthesiser) benchmark that measures bias and consistency together;
    2. the Rust/WASM measurement-core crate;
    3. hardening the aligner for noise, devices, the Rainbow Passage and per-phone confidence.
- **M2:** cue extraction over the open datasets; licence review; reference voice set.
- **M2 data validation (added 2026-12-12; runs after extraction, before any fitting, on training folds only):**
  - **Alignment:**
    1. agreement with MFA on 200 random utterances per corpus;
    2. an acoustic vowel-label check on every token: does a token's formant pattern, scaled by the speaker's s, match its label better than the other vowels'? This gives a mismatch rate per corpus and per speaker;
    3. split-half reliability of every cue per corpus;
    4. a locked human-labelled aligner test. The research is running; candidates are Buckeye and the L2-ARCTIC annotated subset.
  - **Pitch:**
    - octave-jump and creak rates per speaker;
    - a second pitch tracker on a sample, to compare F0 median and p90.
  - **Resonance:**
    - plausible range of s and width of its likely range, per corpus;
    - a second formant method on a sample.
  - **Failure bias:** whether utterances that fail or are dropped differ by gender label, pitch or corpus. Losing high voices more often would bias the model.
  - **Channel and corpus shift:**
    - a band-limit detector on every file, catching upsampled phone audio and MP3 low-passes;
    - per-corpus noise, clipping and /s/ edge fraction;
    - how far each cue's distribution, within a gender label, shifts between corpora. A large shift is a channel effect the model must absorb, for example with a corpus term.
  - **Labels:**
    - Common Voice client_ids with conflicting gender values;
    - LibriSpeech against LibriTTS-P listener judgements, inside the training fold only;
    - the label-noise rate per corpus as an input to the model's flip term.
  - **Leakage:** duplicate speakers within and across corpora, found by speaker-embedding similarity, must not straddle a train/test split. Common Voice users may hold several client_ids.
  - **Wrong or multiple speakers:** speaker-embedding consistency within each speaker id.
  - **Coverage:** speakers and speech minutes by label, pitch band, accent and age where known.
  - **Outcome:** a report in `data/validation/`. Exclusions and down-weights are decided by stated rules before M3 and reported with their counts.
- **M2 data validation result, LibriSpeech and VCTK (2026-12-12, `data/validation/README.md`):**
  - Alignment against MFA: 95.0% and 94.5% of vowel midpoints agree.
  - Split-half reliability of s: 0.991 and 0.998.
  - Gross pitch errors against Praat: 2.4%.
  - s is the same across corpora; the /s/ cues, voiced fraction and hull area are not.
  - Label flips: about 1%.
  - ECAPA finds 33 duplicate-speaker pairs; 14 straddle dev and test. 11 speakers hold more than one voice.
  - **Lead decisions** (made without reading any test-fold cue):
    1. **Duplicates:** pairs at ECAPA cosine 0.758 or above (the equal-prior Bayes point) form duplicate groups.
       - A group that straddles dev and test goes wholly to dev; test loses at most 14 speakers.
       - Within dev, a group goes wholly into its lowest fold.
       - Any moved speaker leaves the M3b v3 test draw.
       - The splits are regenerated by script with the grouping file; the change is disclosed.
    2. **Wrong or multiple speakers:** all 11 flagged speakers (8 dev, 3 test) are excluded everywhere, including the map.
    3. **/s/ cues** are blanked for band-limited speakers (from the per-speaker sample).
    4. **Vowel-label mismatch:** no hand-set down-weight, because the 0.14 rate is an upper bound inflated by natural vowel overlap. It is kept as a reported covariate.
    5. **Label noise:** a flip prior of about 1% in the model. No manual review of low-posterior speakers, since that would select on the outcome.
    6. **Quality:** no exclusion by quality; inverse-variance weights from the s interval instead.
    7. **Corpus terms** for the /s/ cues, voiced fraction, hull area and F0 SD; none for s.
- **M3:** core prediction model and challenger; build and register the evaluation suite; score both once.
- **M3b, formant and resonance improvement round (queued 2026-12-12, owner's request; starts after the M3 core fit):**
  - **Research first, by the researcher agent:** a conclusion and a plan, no code. It covers two kinds of change.
  - **Methods that need no ceiling guess,** or a better design of our own. Candidates to assess, not decisions:
    - **Estimating the scale s directly from the whole spectral envelope.** Scaling the tract is a shift on a log-frequency axis, so s can be found by matching the envelope to vowel templates. Vocal tract length normalisation in speech recognition (maximum-likelihood warp factors) is the established version of this, and it never picks formant peaks.
    - **Envelope methods that use only the harmonics,** a better fit at high pitch: true-envelope, cepstral smoothing, harmonic-sampled fits.
    - **Formant trackers that follow tracks over time** (Kalman or HMM state-space trackers) instead of re-picking peaks frame by frame.
    - **Neural formant trackers.**
    - **Analysis by synthesis** with a vocal tract model.
  - **The weak links we know about:**
    - close vowels ("ee", "oo");
    - high pitch (sparse harmonics);
    - breathy and nasal voices;
    - phone channels and noise;
    - the formant correction behind the weight measures (H1*-H2* is 4-10 dB off at 150-300 Hz with tracked formants);
    - a personal baseline across sessions.
  - **Evaluation:**
    - the same VocalTractLab benchmark, plus the real-voice consistency and warp tests;
    - selection on dev data only;
    - pre-registration before scoring;
    - fresh test seeds, scored once.
  - The "drop close vowels" result (RMSE 0.019 on the v2 test) counts as a lead only. It needs fresh data to be adopted.
  - **Research result and lead decisions (2026-12-12, `docs/research/m3b-formant-plan.md`):**
    - **Shortlist:**
      1. HSTW (harmonic sliding-template warp): a maximum-likelihood log-frequency warp of harmonic amplitudes against per-vowel templates, with no ceiling and no peak picking;
      2. precision-weighted fusion of HSTW and m0avg;
      3. token weighting by stress, aligner confidence and consonant context;
      4. multi-frame DAP as a fallback.
    - **Rejected:** Kalman trackers, neural trackers, tube analysis-by-synthesis, true-envelope peak picking.
    - **Selection rule (lead decision):** a method qualifies if (i) its real within-sex ICC is non-inferior to m0avg, (ii) the upper bound of its SDC difference is at most +0.5 points, (iii) its WORLD warp slope is within 0.03 of 1, and (iv) its synthetic dev RMSE is non-inferior to m0avg (upper bound at most +0.005). Among qualifiers, choose the lowest detectable true change, SDC / slope, on dev.
      - Why: SDC / slope is the change the product can actually detect, and it combines the bias-versus-repeatability trade.
    - **Versioning (lead decision):** every stored reading records its method version. There is no recompute or break handling: until launch there is no old data (AGENTS.md, "No real users yet").
    - **Dev result (2026-12-12, `bench/DEV_M3B.md`, pre-registered in `bench/PREREGISTRATION_v3.md`):**
      - HSTW halves the synthetic RMSE (0.0155 against 0.0337) and the per-vowel error for close vowels, and removes the F0 bias (+0.003 against +0.037).
      - Fusion of HSTW and m0avg gives the best real SDC (1.98% against 3.35%) and cross-session SDC (4.27% against 5.65%).
      - Token weights add nothing. A minimum vowel length of 40 ms beats 80 ms.
    - **Lead decision on criterion (iii), 2026-12-12, made on dev only, before any test data was generated:**
      - The absolute band "WORLD warp slope within 0.03 of 1" fails for every method, the baseline included (m0avg 0.899, HSTW 0.960, fuse 0.924), so it cannot separate methods.
      - WORLD's envelope warp is also not an exact tract scaling, so an absolute band on it was not well founded.
      - (iii) becomes non-inferiority to m0avg: the lower bound of the warp-slope difference must be at least -0.03.
      - Result on dev: fuse and HSTW are carried to the test; the selection quantity SDC/slope is 2.21 for fuse and 3.08 for HSTW.
      - The minimum token length becomes 40 ms for every method.
    - **Fresh test, drawn and committed before any computation:**
      - synthetic v3: a new seed, plus a stress arm for phone channel, breathiness and nasal voice;
      - real: about 40 LibriSpeech speakers with at least 2 chapters, and about 30 Common Voice speakers with clips from at least 2 dates, all from M3 dev fold 4 and not among the 172 speakers already used.
    - **Test result (scored once 2026-12-15, `bench/RESULTS_v3.md`):**
      - Synthetic v3: HSTW and fuse beat m0avg on both arms. Clean RMSE: 0.016 against 0.035. Stress RMSE: 0.029 (HSTW) and 0.043 (fuse) against 0.108. All synthetic predictions held.
      - LibriSpeech v3 (39 speakers): fuse beats m0avg. SDC 1.99% against 2.57%, dSDC CI [-1.18, -0.02]. Cross-session SDC 3.54% against 4.09%. HSTW is not shown better, and its cross-session SDC (5.30%) is worse than m0avg's. m0avg did better than predicted.
      - Hum secondary analysis: only 7 speakers are unflagged, so it is inconclusive; the direction agrees with the primary.
      - Common Voice: the session rule is in Amendment 6 (the tables have no dates). The draw is blocked until the data-repo token reaches `vocalotl/vocalotl-data`.
- **Aligner against human labels (locked, scored once 2026-12-12, `eval_human/RESULTS.md`):**
  - **Primary result:** vowel midpoint inside the right vowel slot on clean TIMIT, 94.3% [93.4, 95.3]. That's below the pre-registered 95% bar, so decision rule 1 applies: vowel-interval work on non-locked data, folded into M3b.
  - **Breakdowns:**
    - MFA scores 95.7% against the same human labels.
    - The MFA-based figures were optimistic by 2.5 points on vowel midpoints and 8 points on boundaries within 20 ms.
    - By F0 band: 94.4% (0-150 Hz), 95.2% (150-200 Hz), 92.7% (200 Hz and up).
    - Pitch-shifted TIMIT shows no drop at +8 semitones (93.9%).
    - Simulated phone chain: 91.2%.
    - Hillenbrand /hVd/ words: 100% for men, women and children.
  - **Weakest vowels:** reduced ih, ah and er.
  - **Retrained on our own MFA labels (2026-12-18, M7 item 7, `docs/research/mfa-labels-results.md`):** the same measure is 95.4% [94.5, 96.3]; boundaries within 20 ms rose by 5.3 points [4.3, 6.4]. Every pre-registered check passed and the new `align.bin` shipped.
  - **Lead to test in M3b, on dev data only:** leave unstressed and reduced vowels (CMUdict stress 0) out of the resonance pooling, or down-weight them.
- **M4:** web app with map, recording flow and live exercises.
  - **Stack and design system (lead decision, 2026-12-12):**
    - Vite + TypeScript (strict) + Svelte 5, built as a static site for GitHub Pages.
    - AudioWorklet for capture and live meters; the Rust crates run as WASM in a Web Worker.
    - The map is drawn in SVG with d3-scale; storage is IndexedDB via `idb`; tests are Vitest and Playwright.
    - The design system is our own, in `app/src/design/`:
      - tokens for colour, type, spacing and radius, in light and dark;
      - WCAG AA contrast, mobile-first, touch targets of at least 44 px;
      - never colour alone for groups: map groups are told apart by marker shape, hatching, position and labels;
      - headless Bits UI primitives styled with our tokens;
      - short copy (owner, 2026-12-12): each result is its value with its range plus at most one sentence; explanations go behind a "How are these measured?" disclosure.
      - charts follow the dataviz procedure: colour plus shape for groups (no pink/blue), a legend, hover or tap tooltips, and both uncertainties shown for the user's point.
    - Why: small bundle and cheap reactivity for live meters on phones; the custom pieces (map, meters, audio checks) gain little from a pre-styled kit.
  - **Design v3 approved by the owner (2026-12-13):**
    - The mockups and design system in `docs/design/` are approved.
    - Owner answers: lagoon cyan replaces violet as the accent; the Practice tab showed "Soon" until M4c shipped (label removed 2026-12-17); the result labels "Female range / Between groups / Male range" are kept.
    - "New recording" replaces "Record again". No AI art.
    - Build order, one screen at a time against the mockups, each checked side by side, with critique and accessibility checks, before the next:
      1. foundation;
      2. Home;
      3. sound check and reading;
      4. result and session page;
      5. map;
      6. Progress;
      7. Settings.
- **M5:** next-step suggestions (definition in "After Release 1"). Shifted own-voice previews were dropped by the owner on 2026-12-15.
- **M6:** privacy, storage and sync (rescoped; see "M6 Privacy, storage and sync").

## Release 1 (owner scope 2026-12-13)

The milestones are internal checkpoints; Release 1 is the first public build. Work runs in this order (4 runs in parallel with 2 and 3):

| Step                      | Milestone     | Exit condition                                                                                                                                                                                                                                                                                                                        |
| ------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Trust                   | M7            | Licence and credits in place (aligner weights' licence checked); every shipped asset inventoried with source, version, licence and redistribution status; public claims match the table above; the hosting origin reviewed; internal routes and study assets out of the public build; a clean checkout builds from documented inputs. |
| 2 Privacy and sync        | M6 (rescoped) | Temporary takes by default; separate controls for history, local audio and cloud audio; a no-save (private) session; a complete reset; optional sync to the user's own storage; the privacy tests below pass on the production build.                                                                                                 |
| 3 Goals                   | M4b           | Approved mockups, then editable goal profiles (feminine, masculine, androgynous, custom, explore); a label-free map view; comparing two takes needs no gender verdict.                                                                                                                                                                |
| 4 Measurement integration | M1b           | Each measure traced from Rust through WASM, the worker, the stored session and the screen, with native/browser parity tests; method and quality metadata saved; experimental measures shown only where the reading supports them.                                                                                                     |
| 5 Practice and perception | M4c, M3c      | Live pitch with user targets; first guided drills; the optional perception estimate; all tested offline and with goal-neutral use.                                                                                                                                                                                                    |
| 6 Pilot                   | M8            | The whole workflow exercised on phones and desktop, including denied permission, noisy input, goal switches, deletion, migration and model failure.                                                                                                                                                                                   |

### M7 Trust and release engineering (new)

1. Root `LICENSE` (MIT, "Copyright (c) 2026 Vocalotl contributors"); `app/package.json` licence field; README, self-hosting guide and the in-app credits agree. The copyright line was confirmed by the owner (2026-12-18: "Yes the copyright line and rainbow passage are fine.").
2. Asset inventory reconciling `ATTRIBUTION.md`, `crates/align/DATA_LICENCES.md` and what `pages.yml` actually deploys; training inputs listed apart from distributed files; the alignment label source and the passage text checked separately. An asset with unclear status is replaced before any claim is made about it. Done 2026-12-18 against a clean build (`docs/assets-inventory.md` sections 1 and 2, with an ok / action status per file); the MFA labels were replaced the same day (item 7). The passage text: the owner confirmed the Rainbow Passage's status is fine (2026-12-18, quoted under item 1) and asked for other readings too ("Also add some other relevant readings so it's not only rainbow passage"): research and design in `docs/research/extra-passages.md`, `docs/research/passage-shift-results.md` and `docs/design/passages-review-1.md`.
3. README and this plan's opening state available, experimental and planned capabilities separately. Done 2026-12-18, checked against `app/src`.
4. Hosting origin: list every site served from the same origin (other project sites of the same account share browser storage with this one). Owner decision (2026-12-15): the owner creates a GitHub organisation and the repo moves there, so the site gets its own origin (orgname.github.io) before any OAuth origin is registered (OAuth origins are bound to it). Migration is by export/import. Timing: after the running extraction and the owner's listening session finish. Done 2026-12-15: the repo is `vocalotl/vocalotl`, the site https://vocalotl.github.io/vocalotl/.
5. Non-commercial dataset terms versus MIT: weights or clips derived from non-commercial sources ship as separately licensed files, never under the MIT grant; the aligner weights need a licence check (open item). Checked 2026-12-18: `align.bin` is trained on LibriSpeech audio (CC BY 4.0) with augmentation (Apache 2.0, CC BY 4.0), so no non-commercial input; its frame labels are now our own MFA labels (CC BY 4.0, item 7). The clips (LibriSpeech, VCTK) are CC BY 4.0, redistributable with credit and changes stated (done).
6. The listening audit (`#/listen`) and its clips leave the public build and get their own build; the gallery route too. Done; re-checked 2026-12-18 by grepping a production `dist` (no page component, no audio; both addresses show Home).
7. Before public launch (owner, Dec 15: "We can do option two if it should give us the exact same data anyway. But leave it in the backlog until we go public"; Dec 18: "Do the aligner label now too."): replace the unlicensed third-party MFA labels with our own. Run Montreal Forced Aligner (same English model family; confirm the model licence first) over the LibriSpeech subsets used, on GitHub Actions; retrain `align.bin`; revalidate against the human-labelled timings (previous agreement 94%) and report any change; update `docs/assets-inventory.md`. Expected to match closely but not byte-identically (MFA version and model differences). **Done 2026-12-18:** MFA 3.4.5 (MIT) with english_us_arpa v3.0.0 (acoustic model and dictionary, CC BY 4.0) over train-clean-100, dev-clean and test-clean (`.github/workflows/mfa-labels.yml`, run 50268958667; release `mfa-labels-v1`, CC BY 4.0); retrained; pre-registered revalidation (`docs/research/prereg-mfa-labels.md`) passed on every criterion: human-label primary 95.4% (was 94.3%), passage gate unchanged (all right texts pass, no wrong text passes), end-to-end pitch and resonance within the bounds (`docs/research/mfa-labels-results.md`). The new `align.bin` shipped.

### M6 Privacy, storage and sync (rescoped; was "progress history and sync")

Design after owner review round 1 (one-time destination setting, one per-session choice, extendible destinations): `docs/design/storage-review-1.md`. Build the destinations to the interface in `docs/design/storage-architecture.md`. Where item 1 below says "per take", the reviewed design replaces it with the one-time setting.

1. Storage modes: temporary take (default; memory only, released on discard or session end, never cached, logged or queued); local history with or without audio; save audio in this browser (explicit opt-in, per take or for future takes); cloud audio only by explicit choice. The active destination is shown before saving, on the result and in Settings. Microphone permission is presented as capture only.
2. ~~Upgrade~~ Dropped (owner, 2026-12-15: "I already told you we don't have real users yet so stop worrying about backwards compatibility."). No upgrade notice or old-data handling exists; the upgrade notice was removed.
3. Full reset clears every Vocalotl-owned key (sessions, audio, targets, preferences, interrupted work) after an inventory of keys; audio-only deletion stays separate; other sites' data untouched.
4. Export: measurements-only by default, audio by separate opt-in, with a warning that the file is readable; exports from before the current format are rejected with a clear error, not converted (a file whose sessions lack `methodVersion` is refused before any write); malformed files never overwrite history.
5. Sync: browser-direct to the user's own Google Drive application data folder (`drive.appdata` scope), loaded only when requested; no app-level encryption (owner decision 2026-12-15: third-party sign-in only, no Vocalotl accounts or server); explicit "Sync now" with pending, failed, last-success and reconnect states; stable ids, revisions, deletion markers and conflict handling; disconnect clears credentials. In-app inspection, restore, export and deletion of the hidden folder. Security review before launch, done by an AI security-review agent (owner decision, 2026-12-15; not an independent human review), scoped to token handling, scope, origin and CSP, and logging. Done 2026-12-15: `docs/design/drive-security-review.md`. Self-hosters get setup instructions. **Built 2026-12-17** (`app/src/lib/drive/`, `app/e2e/drive.spec.ts`; `docs/self-hosting.md`) but **off in the public build** (`VITE_CLOUD_STORAGE=1` turns it on; lead decision 2026-12-17) until the owner has tested sign-in, sync and audio playback against real Google with the `drive-preview` workflow build; the real-Google spike and OAuth publishing remain open.
6. Method versioning: sessions record `METHOD_VERSION` as provenance only. No recompute, outdated state or method break exists (owner, 2026-12-15: no real users yet).

Privacy acceptance tests (production build, CI with mock endpoints and synthetic audio only): fresh visit request log (no analytics, third-party scripts or user data); offline core use after assets load; reference playback only after an explicit action, with no session id or measurement in the request; retention and deletion across reload and a second tab; the consent matrix (fresh install, private session, all four local/cloud audio combinations); sync and recovery (second device, corrupted payload, expired authorisation, quota, account switch, concurrent edits, delete then reconnect); portability.

Wording after the tests pass: "Your voice is analysed on this device. If you enable sync, selected data goes directly to your own cloud account. It is not encrypted by Vocalotl; your cloud provider's protections apply. Vocalotl stores no server copy. Loading the site and playing reference clips contacts the host. You control what you save and export." No claim of anonymous browsing.

### M4b Goals and comparison (new; extends M4, needs approved mockups first)

- Versioned goal profile (stable id, name, optional preset, an objective per cue: band, keep baseline, raise, lower or ignore; baseline session; favourite references). Sessions record the profile and a snapshot of its goals. No migration of old sessions or bands (owner, 2026-12-15: no real users yet).
- Home, Map, Session and Progress updated together: corpus labels optional and sourced ("self-reported in the corpus"), a label-free view, descriptive axis labels, a keyboard and list alternative to the plot, per-axis distance with uncertainty, audio availability shown.
- Androgynous goals: compare references at similar pitch with different resonance and the reverse; no universal midpoint. A pitch change alone never counts as progress on a resonance goal. Explore shows descriptive change with no success score.

- **Built (2026-12-18), from the owner-approved round-2 mockups (`docs/design/goals-review-2.md`).** One goal per person in `localStorage` (`lib/goal.ts`): five starting points, an aim per part (Ignore, Keep, Raise, Lower, Target band), favourite comparison voices, a start session; no migration or profile. Screens: `#/goal` (start), `#/goal/edit`, `#/goal/compare`; Home goal card; Map with a Gender labels chip (label-free view), List view, target, start and favourites; Progress reads its target band and start session from the goal; live practice and drills read the pitch aim. The goal is in the export file and syncs through the Drive destination as its own item (`goal`, newer `updatedAt` wins). Resonance is shown as a percentage (M3c). Verdict words come from `change.ts` unchanged (thresholds untouched); the pitch verdict and "Different mic" on the goal card are covered by the owner's approval of the claims wording for Progress, Home and Session (2026-12-18). Resonance differences show as from → to ("99 → 118 %"), or "+19 pts" where only a difference fits, never a signed % (it reads as relative). `e2e/goals.spec.ts` measures the five round-1 layout items.
- **Built (2026-12-22): heard-as on map voices** (`docs/design/map-heard.md`, owner-approved). Out-of-fold band and one-take span per voice (inspector or phone sheet, list, "Heard in between" rings on the label-free plot), the same kind of span on your result card, ◆ for your latest result; all of it gone when the estimate is hidden. Corpus labels are called "Label".
- **Built (2026-12-22): heard-as as one range** (`docs/design/heard-range-2.md`, concept A, owner-approved): the five steps are one scale with a bar for the range; Settings is Everywhere / Map only / Hidden.

### M1b Measurement integration (new; extends M1 and section 5)

- Trace and test every measure end to end before commissioning new estimators. Weight first (same speaker, matched pitch, level and vowel, same device); CPPS implementation chosen by mobile cost and Praat parity, and named in saved results; /s/ and vowel-space cues only after alignment coverage and browser parity are checked; creak detector per R5 (Amendment 2) before any live indicator; speaking rate as a candidate only.
- Each result is either measured (units, conditions, usable count, uncertainty or a stated limit), interpreted (only where listener evidence links it to perception) or actionable (only where it responds reliably to the intended change). Unusable values are suppressed with a retry hint.
- **Comparison with other voices (owner approved, 2026-12-15).** Weight (H1\*–H2\*, H2\*–H4\*, H1\*–A3\*) and breathiness (CPPS) may be shown against the reference voices only if differences between speakers clearly exceed recording-condition effects. Test on Common Voice dev speakers (varied devices, not in any locked set): per measure, the between-speaker spread against the within-speaker spread across sessions, and the shift between the reference corpora (LibriSpeech, VCTK) and Common Voice for matched speakers' groups. Pre-register the criterion (for example within-sex ICC across sessions at least 0.7, with a bootstrap interval) before scoring it once on a locked set. Pass: the measure goes on the map and in comparisons with its uncertainty. Fail: it stays as change against the user's own same-device baseline. **Result 2026-12-17** (`docs/research/prereg-voice-quality-comparison.md`, `docs/research/voice-quality-comparison-results.md`): all four measures fail (within-sex ICC 0.35 to 0.66 against the 0.70 criterion), so they stay as change against the user's own same-device baseline. **Device follow-up 2026-12-21** (`docs/research/vq-device-diagnosis.md`, `prereg-vq-device.md`, `vq-device-results.md`; explore only; corrected 2026-12-21 after review): for women the device is not why one reading fails (random take-to-take spread is); for men a device share of about 3 dB SD between two devices is not ruled out. The projected (Spearman–Brown, not observed) ICC of a mean of 3 takes meets the ICC criterion for H1\*-H2\*, H1\*-A3\* and CPPS. A device plus its position in a room shifts H1\*-H2\* by 0.6–2.3 dB (DAPS iPhone − iPad), as large as the differences between voices of one sex, and no blind correction recovers it; no unused held-out set exists, so confirmation waits for an owner decision (recommended: a small two-device, three-day recording round).
- First integration test: two matched takes give the same measures natively and in the browser; changing microphone, missing pitch overlap, too few corrected frames or missing historical fields cannot produce a progress claim.

### Progress claims (extends "Targets and progress")

- **Registered and scored (2026-12-17; `docs/research/prereg-pitch-sdc-alerts-DRAFT.md`, dev `docs/research/pitch-sdc-dev-results.md`, locked `docs/research/pitch-sdc-locked-results.md`).** The rule in `app/src/lib/change.ts` calls a change reliable only when it exceeds both the combined reading uncertainty and the cross-session SDC of the measure, and only between sessions recorded with the same microphone and setup:
  - **Resonance (fuse): 7.6%.** Dev SDC 6.88% [6.26, 7.52] over 507 speakers; locked 6.48% [5.07, 7.85] (74 pairs); 2.7% of locked pairs exceed 7.6% with no intervention (target at most 5%: met). It replaces 5.08% (29 speakers with longer sessions), which falsely alerted 12.2% of locked pairs.
  - **Pitch: 3.8 st (24.5% of F0).** Dev SDC 3.32 st [2.87, 3.78]; locked 5.15 st [2.66, 7.79], which missed the prediction (2.4-4.2 st) because of device changes (3.15 st with the same sample rate, 10 st with a different one; 14 of 74 pairs). 4.1% of locked pairs exceed 3.8 st (target met). It only confirms large changes: a sustained 2 st change alerts about 14% of pairs, 3 st about 27%.
  - **Different microphone or setup: no claim.** Sessions differing in input device (id, else label), capture sample rate or browser, or a file against a microphone session, are "not comparable", whatever the size of the change. Files carry no microphone information and are compared only with files of the same rate and browser.
  - **Multi-session alerts do not ship in Release 1.** At most 29 locked speakers reached 3 sessions and 17 reached 4, under the registered 30: not scorable (padded false-alert rates 4.6-6.0%, secondary).
  - The 3.0% figure (M1) is within one recording; 4.27% (fuse) was a dev figure of the m3b draw.
  - Interface: the owner approved the claims wording for Progress, Home and Session on 2026-12-18 (pitch verdict and "Different mic" included; `lib/claims.ts`, `ClaimMark.svelte`).
- **Passages (built 2026-12-18; owner approved the same day).** Measured on 105 VCTK dev speakers reading four texts (`docs/research/passage-shift-results.md`, pre-registered): pitch is comparable across texts, resonance is not (false claims 5.9-9.4%, at most 5% allowed). Until passages are shown comparable, progress compares only sessions of the same passage (`change.ts`, "Not compared · Different text"). Candidates: `docs/research/extra-passages.md`; design: `docs/design/passages-review-1.md`.
- Possible later work: same-device different-day repeats and known shifts on real recordings (the dev and locked sessions mix devices; sessions are not days); multi-session alert rules once enough sessions per speaker exist. Thresholds are derived on dev speakers only; a false-alert rate of at most 5% is the target.
- Where evidence is weak, show the numeric difference and its limit; never "no improvement".

### M4c Live practice and guided drills (new; extends M4 "live exercises" and section 4)

- Live pitch first: low latency, user targets, a voiced-input indicator, uncertain readings flagged, octave errors and silence handled; tested on ordinary phones. Live resonance only after a pre-registered check against the saved-take scale on fresh recordings; forced passage alignment is not reused as a live estimator. Checked 2026-12-18 (`docs/research/live-resonance-results.md`): no candidate passed, so live resonance is not shipped; a held-/IY/ estimator came closest; on real held /i/ (Saarbrücken Voice Database, 2026-12-21, `docs/research/held-iy-results.md`) it failed too (1 s readings ±11 % from the offline measurement of the same vowel), so the thread is closed for readings on the check-in scale. With live vowel labels (owner, 2026-12-21; `docs/research/live-vowels-results.md`, registered, scored once): a causal vowel labeller (92.5 ms look-ahead, 0.50 MB) and per-vowel resonance over the last 10 s passed all nine criteria on 60 LibriSpeech dev speakers (limits of agreement −6.6 / +5.4 %); 3 s and 6 s did not. Built as a worker API (`app/src/lib/livevowel.ts`, `crates/dsp/src/livereso.rs`), no screen; a mockup round and a phone and free-speech check come first. Phone and free-speech check 2026-12-22 (`docs/research/live-vowels-phone-free-results.md`, registered, scored once; the app's own pitch path and `LiveReso`): **failed** on 60 Common Voice phone speakers (limits −10.0 / +8.1 %, coverage 0.64) and 56 EdAcc conversation speakers (limits −11.7 / +10.1 %, repeatability, coverage 0.69); oracle labels also miss the limits, so in free speech the 10 s window, not only the labels, is short of material; for phones this reading is weak, as it rests on a few outlier speakers (review section of the results). Live resonance is not shown; the worker API stays, unused. Retraining and longer windows 2026-12-22 (`docs/research/live-vowels-2-results.md`, registered, scored once): with a labeller also trained on Common Voice and a **20 s** window all nine criteria **pass** on 58 new phone speakers (limits −6.1 / +6.3 %) and 60 clean ones; free speech **fails** at 10, 20 and 30 s on explore (14 speakers; at 30 s only the warp slope). The shipped labeller does as well at 20 s, so the window made the difference, not the retraining. By the registered rule it may go to a mockup round for reading aloud only; still hidden, pending an independent review and the lead's decision. A live drill never replaces a check-in in history. Weight and breathiness checked 2026-12-21 (`docs/research/live-vq-results.md`, registered, scored once on LibriSpeech dev speakers): both can be shown live on the check-in scale without vowel labels. Registered pick: W1f 3 s, B1 3 s. Chosen for the build (post hoc, among settings that passed all nine): W1f 6 s (weight H1\*-H2\* with a pitch-rule formant ceiling; the 3 s limit was marginal, 6 s clear) and B1h 3 s (breathiness CPPS, same numbers as B1 at half the cost); not built, a mockup round and a phone check come first. Breathiness is on since 2026-12-22 (`docs/design/live.md`). Round 4 (`docs/research/live-breath4-results.md`, registered, scored once on 160 fresh Common Voice 28.0 speakers, 2026-12-23): a faster "Too noisy" (13 s instead of 55 s) met every check but one, wrong side in three new places +3.3 points against a limit of 3, so it is **not shipped** and the 60 s rule stays; the clean offset with a live constant of +0.71 dB instead of +1.36 passed (-0.01 dB, bound 0.10 against 0.35), in the app since 2026-12-23.
- **Owner decision, 2026-12-22: show live resonance fast and unsmoothed.** "It doesn't need to average. Showing the live unreliable one is fine since the user can see it move and get a sense that it's unreliable". This replaces the registered accuracy gate for showing it; no registered result changes. Exploratory study (`docs/research/live-resonance-raw.md`): one vowel scatters by about 10 %, which wobbles and does not drift in running speech; noise reads as brighter, and held vowels hardly work with the shipped labeller. Mockup, a dot per vowel under the pitch line, waiting for the owner's approval: `docs/design/live-resonance.md`.
- **Whole-vowel labeller (2026-12-23; `docs/research/live-vowels-3-results.md`, registered, scored once): passed in all four arms and is in the app, still hidden.** A right dot for 63 % of vowels on people's own devices (30 % before), 73 % in clean speech (43 %), 50 % in free speech (22 %; only just over its limits, and nearly every second dot there is wrong). Held "ah" and "ee" show for about 70 to 80 % of the time; a held "oo" stays mostly blank and a held "aw" always. Which dots are shown is one tested function (`isShown`, `app/src/lib/livevowel.ts`). **Before dots can be shown:** the owner's approval of the mockup, a "Too noisy" gate that is fast enough (none yet; noise reads up to 2 to 3 % too bright), the cost on real phones, and the labeller in the idle preload.
- First drills: pitch, resonance, and both in speech, each with a listening example or cue, a short attempt, replay and a next step; every quality can be raised, lowered, kept or explored independently, including steady pitch while exploring resonance.
- The Practice destination ships with real content or not at all. The "Soon" label is removed (owner, 2026-12-17, Q16).
- **Built (2026-12-18), without live resonance** (owner, 2026-12-17: left out until it exists; `docs/design/m3c-m4c-review-1.md`, round 1 answers). Screens: Practice (`#/practice`), live pitch (`#/practice/live`), three drills (`#/practice/drill/pitch|resonance|both`: listen, try, replay, next step). Mockups: `practice`, `practice-live`, `drill`.
  - Live pitch: the dsp's pYIN tracker (`vl_f0_track_vp`, the same one the saved takes use) on a sliding window in a worker (`app/src/lib/livepitch.ts`, `livepitch.worker.ts`). The newest frame is 47 ms old when it is ready (the tracker's 45 ms look-ahead) and updates come every 40 ms, so a sound reaches the screen about 50-90 ms after it is made, plus drawing; one update costs about 3 ms (Node and browser, `livepitch.test.ts`, `e2e/practice.spec.ts`). Since round 4 (2026-12-22) a gate and a light smoother are shipped (below); they add about 1 ms of lag on steps and glides, and a voiced run is drawn once it is 80 ms long, its start filled in. A frame is final once drawn (fixed 2026-12-21: the earlier classifier flagged every jump over 4 semitones and redrew it 50 ms later, 150-230 redraws a minute on read speech, which is what "glitches and realigns" was; `docs/research/live-pitch-smoothing-results.md`). Flagged and not counted: gaps (no voice), creak or floor lock, and octave-like frames (12 or 24 semitones off, 1.5 tolerance; 8 in a row are a real leap). The pitch axis only widens while listening. No voice for 1 s shows its own note. The range is set on the screen for the practice only (Raise: a line to stay above; Lower; Keep: a range; Explore: none); it starts from the target set in Progress if there is one, else Explore. Nothing is recorded, stored or requested.
  - Smoothing and a noise gate were tried (pre-registered, 2026-12-21): a median of 3 then a One Euro filter (jitter 4.7 to 2.5 cents, 30 ms added), and a gate at 10 dB over an adaptive noise floor with 80 ms runs (noise shown as voice 18.5 % to 5.2 % of frames). They failed two registered checks on the confirm data (6.6 points more missed voice at 20 dB SNR, limit 5; more jumps on read speech than the earlier classifier's final trace) and are not shipped; the code is kept off (`CANDIDATE`). Other voices (talkers, TV) are out of reach of any level or voicing gate.
  - Round 3 (pre-registered, 2026-12-22; `docs/research/live-octave-ref-breath-floor-results.md`). Octave reference as a median of the last 5: not shipped (one check failed, jumps at 20 dB SNR 19.01 a minute against 18.45). Breathiness gate floor `G15u5`: shipped. A noise gate with median and One Euro smoothing, more missed voice accepted: passed its registered rule but **held, not shipped**: on clean read speech the rms error against offline pYIN is 100.8 cents against 31.2 shipped, mostly smoothing lag. A lighter smoothing would need a new registered round.
  - Round 4 (pre-registered, 2026-12-22; `docs/research/live-pitch-round4-results.md`): **shipped** part C's gate with no running median and One Euro 0.5 Hz, beta 10 (P10), and `floorFirst` (nothing drawn before the noise floor exists, so a room's noise is not drawn at the start; that wait is capped at 1 s since the review of 2026-12-22, so a voice already sounding when the microphone opens, or speech over a steady hum, is drawn from 1 s on; the cap passed synthetic criteria; on real voices, round 5 saw no harm). Confirm on 24 fresh speakers: every check passed, with accuracy checks added (clean rms error against offline pYIN 34.3 cents against 21.1, limit 36.1; median 3.4 cents; 98.2 % within 50 cents); on-screen jumps 1.16 a minute against 11.83 (1.69 against 17.91 at 20 dB SNR); noise drawn as voice 1.2 % against 9.3 %. The cost, accepted by the owner: voice not drawn 17.2 % against 4.1 % in a quiet room, 24.2 % against 12.1 % at 20 dB SNR.
  - Round 5 (pre-registered, 2026-12-22; `docs/research/live-pitch-round5-results.md`): phrases that start an octave off. **Nothing shipped**: four variants that check a phrase's octave before drawing it cut the wrong frames on synthetic onset errors from 12.8 % to between 0 and 6.3 %, but on 10 fresh speakers wrong starts stayed at 0.60-0.62 % of start frames against 0.61 % (limit 0.46 %), so there was no confirm run. The 1 s cap, first compared on real voices: identical on speech after a pause, no harm on speech already under way. Fixed next to it: "No voice" no longer flashes before a voice sounding from the start is drawn. Diagnosed after it (same document, addendum): recordings that start mid-phrase draw late because the 1 s wait for the noise floor withholds a phrase that ends within it, as designed; a shorter wait was tested in round 6. The rejected octave check is removed from the app code.
  - Round 6 (pre-registered, 2026-12-22; `docs/research/live-pitch-round6-results.md`): a voice already sounding at Start. **Nothing shipped**: a wait of 0.3 s for the noise floor instead of 1 s drew 80.0 % of the voiced speech in recordings that start mid-phrase against 73.1 % (73.2 against 67.5 % at 20 dB SNR) and stayed within the noise limits (4.4 % of noise starts, limit 5 %), but on 20 fresh speakers it drew 1.4 points more frames without voice (limit 0.5). No simple rule for a fricative that forms the first floor stayed within the noise limits on explore. Both gaps stay open; no fresh LibriSpeech women are left.
  - Breathiness, a faster "Too noisy". Round 4 (`docs/research/live-breath4-results.md`): the rule failed one check. **Round 5 (pre-registered, 2026-12-23; `docs/research/live-breath5-results.md`, run 51295821494, scored once): passed**, with an error defined anew after round 4. When a room gets louder and stays so, "Too noisy" comes after about 13 s instead of 54; noise that comes and goes gains almost nothing and switches it 2.3 to 2.6 times a minute. It is in the app for breathiness (`crates/dsp/src/roomnoise.rs`), held to the study's code by `bench/livenoisy`. **Resonance, judged in the same run on the same rule at 30 dB: failed** (rooms and voices make the dots up to 2 % brighter for men), so the live resonance dots stay hidden.
  - Drills: an attempt is never saved; its audio and pitch frames stay in memory while the drill is open and are released on leave (blob URLs revoked, worker ended). Examples: a generated steady tone, and comparison voices chosen by rule from the existing LibriSpeech and VCTK clips (`practice.ts` `pickVoice`: nearest pitch, or the brighter / darker voices within 1 semitone of the pitch; ties by table order); no new audio. The resonance drill uses two words (heed, who'd), neutral, small and large, with the 1-semitone pitch rule around a middle pitch, and measures no resonance. The comparison clips are fetched when played, so they need the network the first time.
  - Not drawn in the mockup and decided in the build: the "Hear it again, slowly" example of the Both drill (one phrase at a time) would need new audio, so the Both drill offers two voices to compare (brighter and darker, or typical, by the chosen resonance aim). Out-of-range pitch is shown as "Above your range" or "Below your range" next to "In your range".

- **Redesign (owner, 2026-12-21; mockups `docs/design/mockups/live.html`, `live-target.html`; `docs/design/live.md`).** One Live screen replaces Practice, Live pitch and the three drills ("This is essentially the same thing, the live meter, applied with different difficult-to-use settings"). Live shows every measure available live, each only when available: pitch first; resonance after live vowel labels (funded research; the closed held-/IY/ thread is superseded by it); weight and breathiness once tested. Targets are three preset ranges (Masculine, Androgynous, Feminine) with Custom and No target secondary; ranges per measure come from the middle 80% of male- and female-labelled reference voices, Androgynous being the gap (pitch 95-145 / 145-170 / 170-230 Hz; resonance 87-98 / 98-103 / 103-115 %; weight and breathiness use the user's own usual). Smoothed trace and an explicit no-voice / noise state. From the drills only an optional "Try" layer stays: hear a tone or example voice, prompts (glide up, hold "ee", read aloud), replay of the take with compare-by-ear and a share-in-range bar; the keep/drop list is in `live.md`. Round 2 (independent review `docs/design/live-review-1.md`): meter first with the target as one chip; no banners or layout shift; the default target is the goal's own range (a direction stays a direction); resonance shows no bands or status until live vowel labels pass their check; weight and breathiness ship only if their live test passes; per-measure aims and "keep near my usual" live in the target sheet's Custom; replay keeps the last 60 s. Known issues to fix in the build: glitching realignment during speech, jumpy readings (smoothing built separately), background noise read as voice. **Approved by the owner 2026-12-21** (round 2, with all five recommendations: tab renamed Live; weight and breathiness only after their live test passes; direction goals shown as Above/Below start; Masculine/Androgynous/Feminine as target names; the result screen keeps its wording). Build starts with pitch only; the other measures sit behind per-measure availability flags. **Built 2026-12-21:** one route `#/live` (the old Practice, live-pitch and drill addresses redirect to it; the Practice tab is now Live with the `audio-lines` icon), the Practice index and the three drills are removed. The target (your goal by default, three presets, Custom, No target) is one choice shared by the screen and its sheet and never changes the saved goal; it lasts until the page is closed. The status pill is held 300 ms and announced after 1.5 s, at most every 3 s; the replay keeps the last 60 s at 16 kHz in memory. Resonance, weight and breathiness rows exist behind flags in `app/src/lib/livemeasures.ts`, all off. Tests: `app/e2e/live.spec.ts` plus unit tests for presets, targets, announcements, the replay buffer and the trace.

### M3c Perception estimate in the app (new; display of the M3 model, which is unchanged)

- Optional, hideable for good (hiding leaves every other feature usable), and available without a gender goal.
- Shows which cues moved the estimate, the input limits and the evidence used to validate this model version.
- Qualitative until listener probabilities are calibrated: no percentages, no androgyny threshold. The mapping from the M3 posterior and typicality to wording is fixed on dev data and pre-registered before the locked M3 tests are scored; display stays qualitative until listener probabilities are calibrated. Too short, noisy or out-of-range recordings get an explanation and a retake suggestion.
- Next to the result: "This is a model's estimate of how this recording may sound to listeners. People may hear it differently. It can't determine your gender." While only corpus labels support the model, add: "This version uses labelled reference voices. Its agreement with human listeners is still being tested."
- Training success is never scored as distance from a binary label, and an estimate never overrides the user's stated preference. A posterior near 0.5 is not evidence of an androgynous percept. The owner listening audit is a development label check, not validation.

### M8 Release pilot (new)

Internal QA on iOS Safari, Android Chrome and desktop across the whole workflow, then a small consented formative round with people across goals (including no-label and switching users) The pilot does not gate launch (owner, 2026-12-15); it gates only training-outcome claims. Internal QA still gates launch. Research sessions stay separate from the product, which has no telemetry.

Status 2026-12-18: internal QA run on desktop, iPhone 13 and Pixel 7 emulation (`docs/qa/release-1-internal-qa.md`). Real iPhone Safari: pass, per the owner ("I tested it on iPhone and it works": recording, saving, live practice); QA item B8 closed. Real Android Chrome not yet tried.

Formative round: draft pack for owner approval in `docs/pilot/` (protocol, consent, optional measurement modules, pre-registration draft), 2026-12-21. Nobody recruited.

### After Release 1

M5 (owner, 2026-12-15: no shifted own-voice previews, that is, no playing the user's voice back with altered pitch or resonance), blind A/B of two takes, several profiles, next-step suggestions (opt-in, only for users who chose a direction, directional goals only; they may rank cues by how far each moves the prediction, but success is never scored as distance from a binary label), a broader curriculum, voluntary research studies (each with its own consent, recipient, fields, retention and withdrawal terms; raw audio needs separate permission; a voice can identify someone, so anonymity is never promised).

## Open items

- Aligner weights: checked 2026-12-18 (M7 item 5): no non-commercial input; trained on our own MFA labels since 2026-12-18 (item 7, CC BY 4.0).
- LibriSpeech and VCTK clip redistribution: CC BY 4.0 (openslr.org/12; VCTK DataShare record), allowed with credit and changes stated, which the notices carry (2026-12-18). Common Voice clips are never playable.
- Rainbow Passage text: closed 2026-12-18, the owner confirmed its status is fine (`docs/assets-inventory.md` item 2). Extra passages (owner, same day): candidates and licences in `docs/research/extra-passages.md`; until passages are shown comparable, progress compares only sessions of the same passage.
- Full texts and per-speaker tables of the published studies.
- Whether the authors of Liebig et al. 2022 or Doukhan et al. 2023 would share audio for testing only (optional, later).
- Validated acoustic definition of "vocal weight" (the evidence is thin).
- Whether iOS Safari honours raw-capture constraints.
- Backlog (UI): highlight the sentence being read on the reading screen (the approved mockup draws it). It needs live alignment of the incoming audio to the passage; the aligner currently runs only on the finished take, so the screen shows the plain passage. Checked 2026-12-21 (`docs/research/live-passage-tracking-results.md`): a streaming tracker (incremental CNN and Viterbi with sentence jumps) is fast enough (about 11-14 ms per 100 ms at 4x CPU throttle) and follows the reader (sentence right 97-98 % of the time, highlight within 0.8 s, recovery after a skip or going back within 1.5 s), but it flashes a wrong, earlier sentence 0.6-0.8 times per reading and agrees with the offline alignment on 94-95 % of speech; registered rule: don't ship. Word-level highlighting is out of reach with the current model (0.33 s look-ahead).

## Key sources

- Hillenbrand & Clark 2009, doi:10.3758/APP.71.5.1150
- Skuk & Schweinberger 2014, doi:10.1044/1092-4388(2013/12-0314)
- Pernet & Belin 2012, doi:10.3389/fpsyg.2012.00023
- Gelfer & Bennett 2013, doi:10.1016/j.jvoice.2012.11.008
- Gelfer & Schofield 2000, doi:10.1016/S0892-1997(00)80092-2
- Leung, Oates & Chan 2018, doi:10.1044/2017_JSLHR-S-17-0067
- Leung et al. 2021, doi:10.1044/2021_JSLHR-20-00747
- Dahl & Mahler 2020, doi:10.1016/j.jvoice.2019.05.012
- Kawitzky & McAllister 2020, doi:10.1016/j.jvoice.2018.07.017
- Shadle, Nam & Whalen 2016, doi:10.1121/1.4940665
- Mehta, Rudoy & Wolfe 2012 (KARMA), doi:10.1121/1.4739462
- Barreda 2021 (Fast Track), doi:10.1515/lingvan-2020-0051
- Reby & McComb 2003; Pisanski et al. 2014, doi:10.1016/j.anbehav.2014.06.011
- Jannetts et al. 2019, doi:10.1111/1460-6984.12457
- Doukhan et al. 2023, arXiv:2404.15176; Netzorg et al. 2024, arXiv:2407.07235
