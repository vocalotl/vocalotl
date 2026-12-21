# Pre-registration: how often the app turns away an honest reading (2026-12-21)

Registered and committed before any take below was built or measured. Code: `bench/rejection/` (takes `takes.py`, VCTK fetch `fetch_vctk.py`, the app's pipeline `assess.mjs`, scoring `score.py`; synthetic tests `test_takes.py`, `test_score.py`), workflow `.github/workflows/rejection-rate.yml` (one dispatch measures and scores). Results go to `docs/research/rejection-rate-results.md`. Scored once.

## Why
Commit 2e7134d made a take that fails a hard check **Not saved** (`app/src/lib/quality.ts` `assessRecording`; `docs/design/bad-recordings.md`, "Revision after the recording-problems study"): wrong text or too few words (the passage gate), too short, voice over noise (the aligner-silence SNR) under 15 dB, loud frames under −60 dBFS, no alignment or no vowels. The risk is that honest readings on ordinary devices are turned away. The recording-problems study's clean takes had a 10th-percentile SNR of 18.0 dB, and espeak readings score about 12 dB, so the 15 dB limit may sit inside the range of real, good rooms. This study measures the Not-saved rate, and the per-measure "Not compared" rate, on real good-faith readings of a text across device classes.

## Data (dev only; no locked set is read or scored)
A **take** = one reading of one text by one speaker on one device, about the length of a Rainbow reading.

| Device class | Source | Speakers | Take |
|---|---|---|---|
| VCTK mic1 (studio, DPA omni) | VCTK 0.92, CC BY 4.0, Hugging Face parquet copy | the 66 VCTK dev speakers of `bench/recfx/speakers.json` (explore + confirm; the live-tracking split, which already removed the 40 speakers of the locked lists `bench/real/test_list.json` and `test_list_v2.json`) | sentences 006-011 (exactly the app's Rainbow text), all six required, abutted in order, 16 kHz; run against the app's own `rainbow.graph` |
| VCTK mic2 (studio, Sennheiser cardioid) | same | same | same, the second microphone of the same sitting |
| LibriSpeech dev-clean (home microphones) | OpenSLR, CC BY 4.0 | the dev-clean speakers of `bench/recfx/speakers.json` (36 in all with dev-other; dev folds of `data/splits/m3_speakers.json`, no locked-list speaker) | chapters in id order, utterances in reading order, consecutive non-overlapping takes of at least 34 s, at most 10 per speaker, never across chapters; utterances with a word outside CMUdict or a digit skipped; run against a graph of the take's own transcript |
| LibriSpeech dev-other (home microphones) | same | the dev-other speakers of the same list | same |
| Common Voice (browser, contributors' own devices, MP3) | Common Voice 26.0 English subsets (CC0; private release copies, never in an artifact or log) | the dev session speakers (`sessions_speakers_dev.txt` of the private release `cv-sessions`: folds 0-3 of `data/splits/m3_speakers_commonvoice.json`, 518 speakers, as the voice-quality and pitch dev work; no fold-4, M3b-test or other locked speaker) | per speaker the largest session (clip-number gap rule, Amendment 6 of `bench/PREREGISTRATION_v3.md`; ties to the earlier), its validated clips in clip-number order, skipping a clip with a word outside CMUdict, a digit or another sample rate, until at least 34 s; clips joined end to end (each keeps its own lead-in and tail), at the clips' own rate; run against a graph of the take's own sentences |

Graphs of a take's own text use the app's graph rules (`crates/align/train/make_passage_graphs.py`: CMUdict pronunciations, stress removed); `takes.graph_of` on the Rainbow text gives exactly the shipped `rainbow.graph` (checked before registration). Speakers without a take (missing sentences, too little in-vocabulary audio) are counted, not replaced.

Not used, with the reason:
- **No other real device recordings exist in the project.** `bench/real/` holds speaker lists of LibriSpeech, VCTK and Common Voice (locked and dev), no device sets.
- **FLEURS** (used once, en_us test, for an aligner robustness check): single sentences without a speaker id, so no same-device reading of passage length can be built.
- EARS, the Speech Accent Archive and PTMV read the Rainbow Passage but are locked whole-dataset tests (or private); not read.

Good faith: VCTK and LibriSpeech speakers read the text they were given; Common Voice clips are validated by listeners' votes. Nobody in these corpora tried to fool the app.

## Measurement (the app's own code)
`bench/rejection/assess.mjs` loads the app's TypeScript (`app/src/lib/analysis.ts`, `quality.ts`, `audio.ts`) through the app's own Vite config in Node and runs **`analyzeTake`** on each WAV with the built WebAssembly of this commit (`crates/dsp` for wasm32, `crates/align/models`): the dsp checks at the file's rate, the aligner on the take's text, the dsp analysis, then `assessRecording`. This is the code the browser runs, not a port. Browser processing (`settings-ignored`) is unknown for corpora and set off. For a take that is not saved the script also records every fatal reason (not only the first) and the voice-over-noise figure, so the outcome can be recounted under another SNR limit with nothing else changed. VCTK mic1 takes are also run against Storm, North Wind and Bakery (wrong-text readings: the guard below). The rule is the one at this commit, including the "Too short" / "Didn't match the text" split of commit 28e6cce, which changes only the reason shown, not which takes are saved.

## Statistics
- Per class: **Not-saved rate** = takes not saved / takes (a pipeline exception the app would show as an error counts as not saved, reported separately), with a speaker bootstrap 95% interval (2,000 draws, seed 20261221); first reason and every reason per take.
- **Overall** = the mean of the class rates (each class with at least 20 takes counts once; the take counts per class are arbitrary). The rate pooled over all takes is reported too.
- **Per-measure Not compared** (resonance, breathiness, weight) per class: share of the saved takes, and share of all takes (a take that is not saved counts as not compared too), with the reasons.
- SNR per class: measured share, 10th, 50th, 90th percentile; counts under 15 dB and at 15-20 dB.
- Recount of every class under SNR limits 15, 14, ... 10 dB (other fatal reasons unchanged).
- Wrong-text guard: share of the VCTK mic1 wrong-text runs that are not saved, and their reasons.

## Acceptable rate (decision rule; `score.py` `decide`, synthetic test `test_score.py`)
**Pass:** overall Not-saved rate ≤ **2%** and every class with at least 20 takes ≤ **5%** (point estimates; the intervals are reported).

**If it fails, the registered change** (applied to `quality.ts`, its tests and `bad-recordings.md` in the same change):
1. The voice-over-noise limit `RECORDING_RULE.fatalSnrDb` becomes the **largest whole dB from 14 down to 10 at which the rule passes** on these takes (recount above). If no limit down to 10 dB passes, it becomes **10 dB** if that lowers the overall rate (else it stays at 15), and the remaining failure goes to the owner.
2. Takes from the new limit up to 20 dB are saved with **resonance and breathiness "Not compared · Too noisy"** (the rule's existing 15-20 dB band, extended down); pitch and weight count. The floor is 10 dB because the recording-problems study measured pitch and weight as note in the 10-15 dB bin (0.16 st, 1.91 dB) and weight caveat under 10 dB.
3. Nothing else changes automatically. A class that fails through the passage gate (text, short), too quiet or no speech is reported to the owner with the reason counts; changing those limits needs the wrong-text guard and new wording, which is not pre-registered here.

Per-measure Not compared has no pass limit; a class above 25% for a measure is pointed out in the results.

The wrong-text guard is reported, not part of the pass: at least 99% of the wrong-text runs are expected to stay not saved (the passage gate validation: 0 of 314 real wrong-text takes passed).

## Predictions
- VCTK (both microphones): Not saved 0-3%; most VCTK takes have no measurable SNR (silence-trimmed, abutted: no pauses), which is a note, not fatal. Wrong-text guard 100% not saved, nearly all "Didn't match the text".
- LibriSpeech dev-clean 0-3%, dev-other 2-8%, mostly "Too noisy"; SNR median 20-28 dB.
- Common Voice 8-20%, mostly "Too noisy" (short clip edges, consumer rooms), then "Too quiet" and the gate; SNR median 15-22 dB.
- **The rule fails** (70%), through Common Voice and SNR; the registered change lowers the limit to 10-13 dB, and Common Voice still exceeds 5% at 10 dB (50%).
- Breathiness and resonance Not compared (of saved takes): Common Voice 30-50%, LibriSpeech dev-other 15-35%, VCTK under 5%. Weight Not compared under 10% everywhere (no browser processing is set; few band limits under 5 kHz).
Missed predictions are reported as missed.

## Threats
- Corpora, not the app in use: no sound check before the take, no browser processing flag, no microphone switching. Common Voice takes are joined clips (each a separate browser recording, so level and lead-in vary inside a take) and MP3; LibriSpeech utterances are cut at pauses.
- VCTK takes have no pauses, so they cannot test the SNR limit; LibriSpeech and Common Voice carry that evidence.
- Common Voice speakers who record more are not over-weighted (one take each), but the dev list keeps only speakers with at least two sessions of 12 clips (keen contributors).
- Device classes are corpora; Common Voice mixes devices in one class and its device mix is unknown.
- The own-text graph of LibriSpeech and Common Voice takes is not one of the app's four texts; the gate itself is the same.
- Too-short and no-speech outcomes cannot happen by construction for well-formed takes at 34 s; they test the pipeline.

## Reported
`docs/research/rejection-rate-results.md`: the tables of `score.py`, the decision, predictions next to outcomes, run id and output hashes; if the rule fails, the change applied. No take, clip or speaker id; Common Voice per-take lines stay in the private release `cv-rejection`.
