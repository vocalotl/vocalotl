# Pre-registration: live pitch smoothing, voicing gate and the "glitch" fix

Written 2026-12-21, committed before any explore scoring of the candidates below and before any confirm audio was tracked. Owner report: live pitch "glitches out and realigns during speech", is "too jumpy and noisy", and "detects a bunch of background noise".

## What was found before this file (diagnosis, explore speech only)
On the 8 explore speakers (below), the live tracker itself (`PitchStream`, sliding-window pYIN) agrees with offline pYIN of the same audio: frames more than 2 semitones (st) off, where both are voiced, 0.00-0.20 % per speaker. The glitch is in the classifier after it (`app/src/lib/livepitch.ts`, `Classifier.push`): any reading more than 4 st from the median of the last 8 counted frames (kept across pauses of up to 400 ms) is flagged and drawn as "unsure" dots, and after 50 ms (120 ms for an octave-like move) the held frames are switched to counted and the trace is redrawn backwards (`revisedFrom`, applied in `liveclient.ts` `#apply`). Ordinary intonation resets after a consonant or a short pause exceed 4 st, so on clean read speech this happened 14-64 times a minute (about 7 frames redrawn each), and 0.4-5.1 % of frames that offline pYIN confirms stayed flagged. A second cause of "realigning": the trace's pitch axis is refitted to the min and max of every counted frame in view (`PitchTrace.svelte`, `dom`), so one stray reading rescales the whole trace.

## Pipeline under test
Tracker unchanged (pYIN, 50 ms integration, 10 ms frames, 45 ms look-ahead, 250 ms re-tracked overlap, a window every 40 ms). The tracker also returns pYIN's voicing probability per frame (`vl_f0_track_vp`, new; same computation as `vl_f0_track`). Frame level: RMS of the 25 ms around the frame centre, dBFS. Then, in order:
1. **Gate** (voicing). A frame passes when the tracker calls it voiced (above the creak floor, 63.57 Hz), its voicing probability is >= theta, and its level is >= the noise floor + M dB; the noise floor is the minimum frame level of the last 3 s (all frames; it tracks quiet moments). A voiced run is shown only once it has lasted R frames; then its first frames are filled in (the only change ever made to frames already sent, and only from "gap" to shown). After a shown run, a gap of at most 3 frames does not restart the count.
2. **Smoother**, in semitones, causal, restarted after a gap of more than 5 frames. Frames whose raw reading is octave-like off the smoothed value (12 or 24 st, +-1.5 st) are flagged "octave", drawn as the octave mark, not counted and not fed to the smoother; 3 octave-like frames in a row (within 1.5 st of each other) restart the smoother at the new level (a real leap), without redrawing them. Creak (at or below 63.57 Hz) stays "unsure". No other frame is held back or redrawn later. (Amended 2026-12-21 before the explore run: the 3-frame restart, so a filter without a median can still follow a real octave leap.)

Candidates (explore grid):
- **RAW**: no smoother (the gated tracker output).
- **EMA**: alpha in {0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6}.
- **MED+EMA**: running median of N in {3, 5, 7}, then EMA with alpha as above.
- **KAL**: constant-velocity Kalman filter (state: pitch, velocity), process noise q (st/s^2, white acceleration) in {50, 100, 200, 400, 800, 1600}, measurement SD r (st) in {0.1, 0.2, 0.3, 0.5}; with and without a median of 5 in front.
- **MED+1EURO** (recommended by the coordinator): running median N in {3, 5, 7}, then a One Euro filter (Casiez et al. 2012): min cutoff in {0.5, 1, 1.5, 2, 3, 5} Hz, beta in {0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5} (per st/s), derivative cutoff 1 Hz.
- **CURRENT**: the shipped classifier, for reference (trace = counted frames after every redraw).

Gate grid: theta in {0, 0.1, 0.2, 0.3, 0.4, 0.5}; M in {off, 6, 10, 14, 18} dB; R in {1, 6, 8, 10} frames (10-100 ms). Harmonicity beyond pYIN's probability is not tried (not exposed by the tracker).

## Data (dev only; no locked set)
- **Speech:** LibriSpeech dev-other (CC BY 4.0), speakers of the M3 dev folds 0-4 (never the locked "test" fold or "excluded"), not disputed, in no locked list under `bench/real/` (`bench/livepitch/pick_speakers.py`, `speakers.json`). Per sex by hash: 4 explore, 8 confirm. Per speaker 4 utterances of one chapter joined with 0.6 s of silence (about 25-60 s). dev-clean was not used: most of its dev speakers are in the M1 locked list.
- **Noise:** DEMAND (CC BY 4.0, zenodo 1227121), channel 1 at 16 kHz. Explore: the first environment of each category (DKITCHEN, NFIELD, OHALLWAY, PCAFETER, SPSQUARE, TBUS); confirm: the other 11 (SCAFE has no 16 kHz file). Noise-only: 60 s from 30 s in, at -50, -40 and -30 dBFS RMS. Speech in noise: each speaker's session plus a segment of a split environment (seeded choice and offset), at 10, 20 and 30 dB SNR (speech level = RMS over the frames offline pYIN calls voiced on the clean speech).
- **Synthetic** (formant-filtered harmonic source with 0.5 % cycle jitter, 3 % shimmer, slow 0.3 % F0 wander and breath noise at 20 dB; generator in `bench/livepitch/synth.ts`): steady 3 s vowels; steps of +-3, +-5, +-7 st at 1.0 s; glides of +-12 st in 1 s after 0.5 s steady. Explore: base pitches 110, 160, 220, 300 Hz, seed 1. Confirm: 95, 130, 190, 250, 340 Hz, seed 2.
- Everything runs at 16 kHz (the tracker resamples to 8 kHz either way; the phone microphone is usually 48 kHz). Audio stays outside the checkout.

## Measures
Reference: offline pYIN (`vl_f0_track`) of the clean audio (speech: the clean speech under the mixture; synthetic: the clean signal). "Shown" = frames the pipeline draws as counted readings, with their shown value.
1. **Jitter** (steady phonation): SD in cents of the shown values from 0.5 to 2.5 s of each steady vowel; median over vowels. Reported with the reference's own SD.
2. **Glide lag**: steps: time from the step until the shown value first passes 90 % of the step (in st); glides: per shown frame in the middle 60 % of the glide, the time since the true contour had the shown value; median per glide. Lag = the larger of the median step time and the median glide time. This is the lag in audio time; the look-ahead (45 ms) and the update interval (up to 40 ms) come on top for the wall clock and are the same for all candidates.
3. **Added latency**: the same two quantities minus those of RAW with the same gate; the larger of the two.
4. **False voiced rate** (noise only): shown frames / all frames, mean over environments and levels.
5. **Missed voiced rate** (speech in noise, 10/20/30 dB, and clean): reference-voiced frames not shown / reference-voiced frames, pooled over speakers.
6. **Glitch rate** (clean speech and 20 dB): per minute, jumps the reference does not have: frames i where the shown value moved more than 2 st within 30 ms (i-3 to i, all shown) while the reference over the same frames is voiced and moved less than 1 st, or is not voiced. Also reported: off-reference episodes (runs of >= 5 shown frames more than 2 st from the voiced reference) per minute, redraws of already shown frames per minute, and RMS error in cents against the reference on frames both voice.

## Decision rules
- **Gate** (chosen first, on explore, with RAW): among gate settings whose missed voiced rate is at most that of no gate (theta 0, M off, R 1) plus 5 points at 20 dB SNR and plus 3 points on clean speech, the lowest noise-only false voiced rate; ties within 0.2 points: smaller R, then smaller M, then smaller theta.
- **Smoother** (with the chosen gate, on explore): among candidates with added latency <= 80 ms, glide lag <= 150 ms, and a clean-speech glitch rate no higher than RAW's, the lowest jitter; ties within 0.5 cents: lower clean-speech glitch rate, then the simpler family (RAW, EMA, MED+EMA, KAL, MED+1EURO in that order).
- Both are frozen in `bench/livepitch/frozen.json` and committed before the confirm run.
- **Confirm** (once, frozen settings, confirm speakers, confirm noise, confirm synthetic set): ship the frozen pipeline if on confirm it keeps added latency <= 80 ms and glide lag <= 150 ms, has lower jitter and a lower clean-speech glitch rate than CURRENT, a lower noise-only false voiced rate than no gate, and missed voiced at 20 dB within 5 points of no gate. Otherwise report and keep the shipped classifier (apart from the redraw fix, which does not depend on these numbers). Results go to `docs/research/live-pitch-smoothing-results.md` as they come out.

## Known limits
- Out of scope: other voices (background talkers, TV, music). They are voiced and pitched; a level and voicing gate cannot tell them from the user. Said once, in the results.
- Steady phonation and glides are synthetic; read speech has no known true pitch, so it is scored against offline pYIN, which is itself an estimate.
- DEMAND channel 1 is one microphone of an array, not a phone; the noise is mixed digitally, not acoustically.

## Amendments after the first explore run (2026-12-21, before any confirm audio was tracked)
The first explore run (gate grid and smoother grid) showed three faults of the set-up, not of a candidate; they were fixed and the explore run repeated. Nothing else changed (grids, measures, rules).
1. **Noise floor.** The minimum level of all frames of the last 3 s rises to the voice itself in a note held longer than 3 s, and in a recording that starts with voice, so the gate closed on steady voices (every synthetic item failed). Now: the minimum level of the frames the tracker calls unvoiced in the last 3 s, kept while there is none.
2. **Synthetic items** start with 0.5 s of room noise only (the generator's breath noise at its quiet level), as a live session does; all times above are counted from the end of that lead-in.
3. **Glitch rate.** A smoother shows a real jump a few frames late, and the first definition (the reference over the same 30 ms) counted that as a glitch. A jump now counts as in the reference when the voiced reference moved at least half as far within the last 130 ms (frames i-13 to i).
Also seen in that run and reported, not changed: pYIN's voicing probability is low on real read speech (median 0.16 on reference-voiced frames, against 0.86 on the synthetic vowels), so every theta >= 0.1 loses about half of the speech; the rule then selects theta = 0.
4. **Smoother rule, one more condition** (a change of the rule after seeing explore results, made before any confirm audio was tracked, and flagged as such). With the rule as written, the repeated explore run chose MED7+1EURO (min cutoff 0.5 Hz, beta 0.2): jitter 2.6 cents against 5.5 for RAW, but on clean read speech it is more than 2 st off the reference in 32.5 episodes a minute (RAW 0.4) and 157 cents RMS (RAW 43): the heavy low-pass flattens intonation in speech, which the synthetic steps and glides did not show. A smooth trace that misdraws speech does not meet the aim, so the smoother rule adds: **off-reference episodes on clean speech at most RAW's plus 1 a minute.** Everything else unchanged. The confirm decision adds the same condition against RAW with the frozen gate.

