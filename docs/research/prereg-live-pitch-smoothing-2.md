# Pre-registration: live pitch smoothing and voicing gate, round 2

Written 2026-12-21 and committed before any round-2 audio was tracked or scored. Round 1: `prereg-live-pitch-smoothing.md` (amendments 1-4) and `live-pitch-smoothing-results.md`. Round 1 shipped the glitch fix (frames are final once drawn; the pitch axis holds while listening) and kept its candidate gate and smoother off: on confirm it failed 2 registered checks (clean-speech glitch rate 2.7 a minute against 1.4 for the earlier classifier; missed voice at 20 dB SNR 6.6 points over no gate, limit 5). The owner still wants a smoother, less noisy live pitch. The lead decided on a second round; the gate is not waived.

## What changes from round 1, and why (decided before any round-2 scoring)
1. **Comparator: the shipped pipeline.** Every check compares against what the user sees now: the tracker's own voicing, no level gate, no smoother, frames final once drawn (`SETTINGS` in `app/src/lib/livepitch.ts`; the harness checks that the app's default classifier gives the same numbers). Round 1's glitch check compared against the earlier classifier's *final* trace, after all its redraws: what that classifier drew on screen in the meantime (157.8 redraws a minute on confirm) was not counted, so it looked cleaner than what users saw. The earlier classifier is still reported, with its redraws counted as on-screen glitches, for reference only.
2. **Glitches as drawn on screen.** The trace (`PitchTrace.svelte`) joins counted readings up to 2 frames apart and lifts the pen at any flagged frame (unsure dot or octave mark). A glitch is a counted frame i whose line moved more than 2 st from the earliest joined point among frames i-3 to i-1, while the voiced offline reference did not move at least half as far within the last 130 ms (round 1 amendment 3); counted per frame, as in round 1. Every change to a frame already drawn also counts as one glitch (none of the round-2 pipelines makes any: checked by the harness self-test). Round 1 required 4 counted frames in a row, so a jump across a 1-2 frame gap, which the screen draws as a line, was missed.
3. **Noise floor, two set-up corrections** found by a synthetic rehearsal (no recorded audio), applied to every gated candidate: (a) the floor moves only on unvoiced frames. Round 1's code expired old floor entries on every frame, so in a voiced stretch longer than the window the floor jumped to the last unvoiced frame before it (the onset of the voice, nearly as loud), which amendment 1 meant to prevent. (b) Optional `floorRun`: only unvoiced runs of at least that many frames move the floor; without it a 1 s window closes the gate in the middle of a held synthetic note (a single unvoiced dropout inside the voice became the floor).
4. **Sudden noise.** New noise-only items: 3 s of a noise at -60 dBFS, then the same noise at -40 or -30 dBFS for 10 s; the false voiced rate is counted over the 10 s. The noise measure used for checks and choice is the mean of the steady-noise rate and this onset rate (round 1's noise items start with the noise, so a floor that rises slowly was never tested).

## Pipeline and candidates
Tracker unchanged (pYIN, `PitchStream`). Classifier as round 1 (`Classifier` with `Settings`; octave-like frames flagged, 3 in a row are a leap; creak flagged), plus three options added to `Settings` (the public API only gains fields):
- `floorS`: the noise floor window (s; default 3).
- `floorRun`: shortest unvoiced run that moves the floor (frames; default 1).
- `seed`: when a voiced run held back by the shortest-run rule is shown and the smoother has restarted, the smoother, the running median and the octave check start at the median of the run's held readings (creak left out), so a stray first reading does not drag the start of a syllable.

Smoother for every candidate: round 1's, running median of 3, then One Euro (min cutoff 0.5 Hz, beta 0.5, derivative cutoff 1 Hz). Candidates: the 8 combinations of
- gate: **10 dB, 80 ms** (round 1) or **6 dB, 60 ms** (lighter);
- floor: **3 s** (round 1, `floorRun` 1) or **1 s, unvoiced runs >= 50 ms** (`floorS` 1, `floorRun` 5: rises within about 1 s when a noise starts);
- start of a run: **plain** (round 1) or **seeded**.
The first (10 dB, 80 ms, 3 s, plain) is round 1's candidate with the floor corrections (reference). No other values are tried (multiplicity).

## Data (dev only; no locked set)
- **Speech.** No eligible dev-other speaker is left, and only 7 F + 7 M train-clean-360 speakers are in no list, so the pool is **LibriSpeech train-clean-360 and train-other-500** (CC BY 4.0), M3 dev folds 0-4 of `data/splits/m3_speakers.json` (never the locked `test` fold, never `excluded`), not touched or disputed, and **not named in any JSON file anywhere under `bench/`** (65 files: every study's speaker list, including `bench/livevq/speakers.json`, `bench/livevowel/speakers.json`, `bench/live/speakers.json`, `bench/vq_multiday/speakers.json`, round 1's `bench/livepitch/speakers.json`, every locked list under `bench/real/`, and every result file) or `data/validation/exclusions*.json`; any number in those files counts as a speaker id (conservative). Verified: the picker asserts that none of the chosen speakers appears in any of those files. Eligible: 81 F, 92 M. Per sex by sha256("20261221:livepitch2:<speaker>"): 6 explore, 12 confirm (36 speakers: 33 train-other-500, 3 train-clean-360). List: `bench/livepitch/speakers2.json` (`bench/livepitch/pick_speakers2.py`). Per speaker, as round 1: the first chapter (sorted) with at least 4 utterances, its first 4 utterances, joined with 0.6 s of silence.
- **Noise.** DEMAND (CC BY 4.0). All 16 environments with a 16 kHz file were used in round 1, so where new is possible it is new: **SCAFE** (never used; 48 kHz file resampled to 16 kHz) goes to confirm; **channel 16** instead of channel 1; a **new split** of the other 16 by sha256("20261221:livepitch2:<ENV>"): explore NRIVER, NFIELD, PSTATION, OHALLWAY, SPSQUARE, DKITCHEN; confirm PRESTO, DWASHING, TBUS, NPARK, TMETRO, DLIVING, OOFFICE, STRAFFIC, OMEETING, TCAR, PCAFETER, SCAFE; **new segments**: from 120 s into each recording (noise-only steady: 120-180 s, round 1 used 30-90 s; onset items: 180-193 s; speech mixtures: a seeded offset anywhere from 120 s). Levels and SNRs as round 1 (noise-only -50, -40, -30 dBFS; speech at 10, 20, 30 dB SNR and clean).
- **Synthetic** (`bench/livepitch/synth.ts`, as round 1): new pitches and seeds. Explore 105, 150, 210, 280 Hz, seed 3; confirm 100, 140, 200, 260, 330 Hz, seed 4.
- Runs on GitHub Actions (`.github/workflows/livepitch2.yml`: `bench/livepitch/fetch2.py`, then `bench/livepitch/eval2.ts`); only result tables are uploaded; no audio leaves the runner.

## Measures
As round 1 (jitter on steady vowels, step and glide lag, added latency, missed voiced rate, off-reference episodes, RMS error), with these changes: added latency is over the shipped pipeline; glitches per minute as drawn on screen (above); noise false voiced = mean of steady-noise and sudden-onset rates (both also reported). Also reported: flagged frames (unsure dots and octave marks) per minute of clean speech.

## Decision rules
**Checks** (each candidate against the shipped pipeline on the same set):
1. added latency <= 80 ms; 2. glide lag <= 150 ms; 3. jitter below shipped; 4. on-screen glitches on clean speech below shipped; 5. on-screen glitches at 20 dB SNR below shipped; 6. off-reference episodes on clean speech <= shipped + 1 a minute (speech accuracy, round 1 amendment 4); 7. noise false voiced below shipped; 8. missed voiced at 20 dB SNR <= shipped + 5 points. On explore only, also: 9. missed voiced on clean speech <= shipped + 3 points (round 1's gate rule).

**Explore** (once, `livepitch2.yml` set explore): among candidates that pass all 9 checks, the lowest noise false voiced rate; within 0.5 points, the lower clean on-screen glitch rate, then fewer changes from round 1's candidate, then the order above. Frozen in `bench/livepitch/frozen2.json` and committed before the confirm run. If none passes on explore, no confirm run: round 2 ends with nothing shipped.

**Confirm** (once, frozen candidate, confirm speakers, noise and synthetic set): **ship it** (turn it on in `SETTINGS`) if it passes checks 1-8; otherwise report and keep the shipped pipeline. The round-1 reference and the earlier classifier are scored for the report only. Results go to `docs/research/live-pitch-smoothing-results-2.md` as they come out.

If shipped, with tests that fail before and pass after: unit tests of the classifier (room noise alone shows nothing, a sudden noise is gated within its floor window, a wobbling voice is smooth, a syllable that starts with a stray reading is not dragged) and e2e with the fake microphone (room noise shows no trace; a wobbling voice draws a smooth line; syllable onsets are not dragged).

## Predictions (before any round-2 scoring)
Shipped pipeline on confirm: jitter 4-6 cents; steady-noise false voiced 8-25 %, onset 8-30 %; missed voiced clean 1-4 %, 20 dB 6-14 %; on-screen glitches 2-6 a minute clean, 8-20 at 20 dB.

| Candidate group (confirm, if it were run) | Noise false voiced (mean) | Missed 20 dB over shipped | Clean on-screen glitches / min | Jitter (cents) | Added (ms) |
|---|---|---|---|---|---|
| 10 dB / 80 ms, 3 s floor (round 1 reference) | 3-9 % | +4 to +9 points | 1.5-4 | 2-3.5 | 20-40 |
| 6 dB / 60 ms, 3 s floor | 5-12 % | +1 to +5 points | 1.5-4 | 2-3.5 | 20-40 |
| 1 s floor (runs >= 50 ms) instead of 3 s | onset rate 30-70 % lower than with 3 s; steady about the same | +0 to +2 points more | about the same | same | same |
| seeded instead of plain | same | same | 10-40 % fewer | same | same, step lag within 10 ms |

Expected pick: 6 dB / 60 ms, 1 s floor, seeded (about 50 %), else 6 dB / 60 ms with the 3 s floor. Expected confirm outcome: passes all 8 checks (about 60 %); the most likely failure is missed voice at 20 dB (check 8) or the clean glitch rate (check 4), which round 1's candidate barely beat against the shipped pipeline (2.7 against 3.2).

## Known limits (said once)
As round 1: other voices (talkers, TV, music) are out of scope; steady phonation and glides are synthetic; read speech is scored against offline pYIN; DEMAND channel 16 is one microphone of an array and the noise is mixed digitally. The DEMAND environments other than SCAFE were heard in round 1 (other channel and segments).
