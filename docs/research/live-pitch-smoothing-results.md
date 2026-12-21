# Results: live pitch glitch, smoothing and voicing gate

Pre-registration: `prereg-live-pitch-smoothing.md` (with amendments 1-4, all committed before the confirm run). Harness: `bench/livepitch/eval.ts` (stage 1 runs the app's own `PitchStream`; stage 2 the app's own `Classifier`), synthetic voices `bench/livepitch/synth.ts`, frozen settings `bench/livepitch/frozen.json`, raw tables `bench/livepitch/results/`. Run 2026-12-21 on the dev box (under 10 minutes per run). Dev data only: LibriSpeech dev-other dev-fold speakers (8 explore, 16 confirm), DEMAND noise (6 explore environments, 11 confirm), synthetic vowels (4 explore pitches, 5 confirm).

**Outcome.** The glitch is found and fixed (shipped). The candidate smoother and noise gate were chosen on explore and **failed two of their registered ship checks on confirm**, so per the registered rule they are **not shipped**; the code stays (off) for a next round.

## 1. The glitch ("glitches out and realigns during speech")
Cause: the classifier after the tracker, not the tracker.
- `app/src/lib/livepitch.ts` (before, commit 16054da) `Classifier.push`: a reading more than `JUMP_ST` = 4 st from the median of the last 8 counted frames was flagged "unsure" (drawn as open dots, the number blanked); the level was kept across pauses up to `LEVEL_AGE` = 400 ms. When the new pitch held for `HOLD_JUMP` = 5 frames (`HOLD_OCT` = 12 for octave-like moves), the held frames were switched to counted and `revisedFrom` was returned; `liveclient.ts` `#apply` then turned those frames into line, redrawing the trace backwards. Speech resets pitch by more than 4 st at most new words and phrases, so this fired constantly.
- `PitchTrace.svelte` `dom`: the pitch axis was refitted to the min and max of every counted frame in view, so one stray reading, or a high stretch scrolling out of the 10-second window, rescaled the whole trace.
- Ruled out: the tracker itself (sliding-window pYIN vs offline pYIN of the same audio: frames more than 2 st apart where both are voiced, 0.00-0.20 % per explore speaker; a longer overlap, 100 or 300 frames, changed nothing), buffer trimming, time base (frames are numbered by samples, not clocks).

Measured: on clean read speech (explore) the old classifier redrew already shown frames 14-64 times a minute (152.7 frames a minute pooled); in the real app (headless Chromium, fake microphone playing explore speaker 4831 for 30 s) 115 drawn frames were redrawn (230 a minute) and 8.6 % of voiced frames were flagged. After the fix, same set-up: 0 redrawn; 0.9 % (4831) and 0.1 % (8288) flagged.

Fix (shipped): a frame is final once sent. No jump rejection and no hold-and-redraw; octave-like frames (12 or 24 st +-1.5 off the shown pitch) are flagged and 3 in a row are taken as a real leap (no redraw); creak stays "unsure". The pitch axis uses the 2nd-98th percentile of counted readings and only widens while listening. The number keeps the median of the newest 3 counted frames.

## 2. Smoothing (explore, chosen gate)
Best setting per family under the registered rule (amendment 4 added: off-reference episodes on clean speech at most RAW's + 1 a minute). Jitter: SD of the shown pitch on steady synthetic vowels; lag: step 90 % time / glide delay, audio time; added: over RAW.

| Candidate (best of family) | Jitter (cents) | Lag step/glide (ms) | Added (ms) | Glitches/min clean, 20 dB | Off-ref episodes/min | RMS vs ref (cents) |
|---|---|---|---|---|---|---|
| RAW | 5.5 | 10 / -2 | 0 | 2.5, 6.6 | 0.4 | 43 |
| EMA alpha 0.4 | 5.0 | 50 / 14 | 40 | 2.1, 2.5 | 0.4 | 69 |
| MED3 + EMA alpha 0.5 | 5.1 | 50 / 18 | 40 | 2.5, 2.5 | 0.6 | 95 |
| Kalman CV q 400, r 0.3 | 5.8 | 30 / -1 | 20 | 2.1, 5.3 | 0.4 | 67 |
| **MED3 + One Euro (0.5 Hz, beta 0.5)** (chosen) | **3.3** | 50 / 20 | 30 | 2.5, 3.2 | 0.6 | 101 |
| CURRENT (old classifier) | 5.5 | 10 / -2 | 0 | 4.0, 15.3 | 0.2 | 24 |

Before amendment 4 the rule chose MED7 + One Euro (0.5 Hz, beta 0.2): jitter 2.6, but 32.5 off-reference episodes a minute on speech (it flattens intonation). The coordinator's recommendation (median, then One Euro) won; the heavier settings of it misdraw speech. Reference jitter of offline pYIN on the same vowels: 5.5 cents.

## 3. Voicing gate (explore, RAW smoother)
pYIN's voicing probability is low on real read speech (median 0.16 on reference-voiced frames; 0.86 on synthetic vowels), so every threshold >= 0.1 lost about half of the speech; the rule chose theta 0. Chosen: level >= 10 dB above the noise floor (quietest unvoiced frame of the last 3 s), runs >= 80 ms.

| Gate | False voiced, noise only | Missed voiced clean / 30 / 20 / 10 dB SNR |
|---|---|---|
| none | 8.3 % | 2.7 / 5.3 / 8.7 / 17.0 % |
| 10 dB, 80 ms (chosen) | 2.1 % | 5.6 / 8.0 / 12.1 / 25.2 % |

Harmonicity beyond pYIN's probability was not tried. Out of scope: other voices (background talkers, TV, music) are voiced and pitched, and no level or voicing gate can tell them from the user.

## 4. Confirm (scored once, frozen settings)

| Pipeline | Jitter | Lag | Added | False voiced (noise) | Missed clean/30/20/10 dB | Glitches/min clean, 20 dB | Off-ref/min | Redraws/min |
|---|---|---|---|---|---|---|---|---|
| Frozen gate + smoother (candidate) | 2.5 | 40 / 21 | 30 | 5.2 % | 6.4 / 10.4 / 16.7 / 32.5 % | 2.7, 4.4 | 0.4 | 0 |
| Frozen gate, RAW | 4.7 | 10 / -1 | 0 | 5.2 % | 6.4 / 10.4 / 16.7 / 32.5 % | 1.7, 4.4 | 0.1 | 0 |
| No gate, RAW (shipped) | 4.7 | 10 / -1 | 0 | 18.5 % | 1.2 / 5.1 / 10.1 / 21.0 % | 3.2, 14.7 | 0.1 | 0 |
| No gate, frozen smoother | 2.5 | 40 / 21 | 30 | 18.5 % | 1.3 / 5.1 / 10.1 / 21.0 % | 6.7, 14.1 | 0.4 | 0 |
| CURRENT (old classifier) | 4.7 | 10 / -1 | 0 | 18.0 % | 2.2 / 5.7 / 10.8 / 21.9 % | 1.4, 11.3 | 0.0 | 157.8 |

Registered ship checks for the candidate: added latency <= 80 ms: pass (30). Glide lag <= 150 ms: pass (40 / 21). Jitter below CURRENT: pass (2.5 vs 4.7). Off-reference episodes <= RAW + 1: pass. Noise-only false voiced below no gate: pass (5.2 vs 18.5 %). **Clean-speech glitch rate below CURRENT: fail (2.7 vs 1.4).** **Missed voiced at 20 dB within 5 points of no gate: fail (16.7 vs 10.1, +6.6).** Decision as registered: not shipped; the shipped classifier is the redraw fix alone (no gate, no smoothing). Parity: at the confirm run the app's default settings were the candidate's and gave the same numbers as the frozen pipeline in the harness.

Read with care:
- CURRENT's low glitch and error numbers are its final state after every redraw: frames it flagged are left out of the line (counted as missed), and what was on screen in the meantime (157.8 redraws a minute) is not in these numbers. The registered check compared against those final numbers anyway.
- The gate itself halves the glitch rate in noise (20 dB: 4.4 vs 14.7 a minute) and cuts noise-only false voice from 18.5 % to 5.2 %, at 6.6 points more missed voice at 20 dB. The smoother halves jitter but adds onset jumps on speech (6.7 vs 3.2 a minute without a gate). A next round could pre-register a lighter gate (for example 6 dB, 60 ms) and a smoother that starts each run from a median instead of the first frame, on fresh speakers.
- The noise floor adapts down at once but up only after 3 s, so a noise that starts suddenly is held back only by the tracker's voicing (and the 80 ms run) for up to 3 s.

## Tests (each fails on the code before the fix and passes after; checked by running them against the old code and an old build)
- Redraw fix: unit `Classifier > shows a new syllable that starts 5 semitones away after a short pause at once, and never changes a frame it has shown` (before: 12 changes); e2e `live pitch, speech-like syllables: each is drawn at once, no unsure dots, nothing already drawn is redrawn` (before: 16-18 redrawn frames).
- Octave leap without redraw: unit `follows a real octave leap once it holds for HOLD_OCT frames`.
- Axis: e2e `live pitch: the pitch axis does not rescale while listening when readings scroll out of view` (before: 150-350 Hz became 140-240 Hz).
- Candidate gate and smoother (not shipped; tests keep them working): unit `Classifier with the candidate gate and smoother` (80 ms runs, noise floor, smoothing and step), `PitchStream` noise colours, voice over noise, wobbling voice. Before: all fail. E2e tests written for them (noise-only room, wobbling voice) failed on the old build and passed with the candidate; they were removed with the decision not to ship.
- Guard: e2e `live pitch, a glide: the trace follows it through the middle and arrives` (passes before and after).
