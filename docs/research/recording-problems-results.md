# Recording problems and the app's measures: results (2026-12-21)

Registered in `docs/research/prereg-recording-problems.md` (commit f4c06aa, amendment 1 at aa52336) before any confirm take was measured; scored once. Confirm run **50756398748** (commit aa52336; 8 shards and the score job, all successful; artifact `recfx-confirm-result`, score JSON sha256 `4d418c50…49e5`, per-shard cue hashes in the artifact's `shards.txt`). Explore run 50752970223 (explore speakers only). No locked set was read. `docs/design/bad-recordings.md` was not edited (under owner review); this page lists where the evidence agrees or disagrees with it.

**Data.** 76 confirm takes: VCTK 48 (32 F, 16 M; Rainbow sentences 006-011, the app's text; p292 and p315 have no Rainbow audio, amendment 1) and LibriSpeech dev 28 (15 F, 13 M; 34 s of one chapter). 61 conditions per take (4,606 measured lines; 1 failed: a truncation to 2/6 of the text with no vowel long enough). Measured with the app's native pipeline (`vocalotl-cues --scale-method 2 --f0-track`). Usable on the clean take: pitch 76, resonance 76, breathiness 72, weight 39 (weight needs 150 corrected frames; many 35 s VCTK readings fall short). Vowel tokens used on the clean takes: median 34.5, 10th percentile 22, under 20 in 7%. The measured SNR (the app's aligner-silence SNR) of the clean takes: median 22.7 dB (10th-90th percentile 18.0-30.0).

**Statistic.** Shift = degraded minus reference take (clean; or the same take with pink noise at 30 dB for the gate, fade, automatic gain, browser and Voice Isolation models). P95 = 95th percentile of |shift| over takes, [speaker-bootstrap 95% interval]. **Fatal** if P95 > the app's change threshold T, **caveat** if > T/2, else **note**. T: pitch 3.8 st (also the yardstick for pitch upper), resonance 7.6% (7.33 on the log scale), weight 5.0 dB, breathiness 2.6 dB (the app's values since 27771c1; the request named the earlier 10.9 / 2.74 dB, see "Older thresholds"). Pitch variability has no threshold (reported only). "Lost" = the measure was usable on the reference and is not after (the app shows no number; not a wrong number).

**Stand-ins.** Browser processing = WebRTC audio processing from `webrtc-noise-gain` 1.3.0 (an older WebRTC library than browsers ship; always high-passes). Voice Isolation = DeepFilterNet3 (open neural suppressor, `deep-filter` 0.5.6); Apple's model is not available, so these rows say what a strong neural suppressor does, not what Voice Isolation does. The gate, noise-reduction fade and automatic gain are simple DSP models (`bench/recfx/degrade.py`).

## Evidence category per check (the registered mapping: the mildest simulated severity the check flags)

Cell: evidence category (P95); "fatal from X" = the mildest simulated severity at which that measure becomes fatal. The last four columns compare with the outcome `bad-recordings.md` gives each measure ("caveat, X only" means note for the others; pitch upper follows pitch).

| Check | pitch | upper | resonance | weight | breathiness | bad-recordings.md | Agrees for | Evidence milder for | Evidence stricter for |
|---|---|---|---|---|---|---|---|---|---|
| Too quiet (< -60 dBFS) | note (0.10) | note (0.20) | caveat (5.75); fatal from -70 dBFS | note (1.18) | fatal (4.34) | fatal | breathiness | pitch, upper, resonance, weight | - |
| Clipping (> 0.05%) | note (0.01) | note (0.03) | note (1.19) | note (0.50) | note (0.24) | caveat | - | pitch, upper, resonance, weight, breathiness | - |
| Sound cut off (gate) | note (0.04) | note (0.09) | note (1.02) | note (0.41) | note (0.23) | caveat | - | pitch, upper, resonance, weight, breathiness | - |
| Noise-reduction fade | note (0.04) | note (0.14) | note (1.03) | note (0.46) | note (0.22) | caveat | - | pitch, upper, resonance, weight, breathiness | - |
| Automatic gain | note (0.03) | note (0.13) | note (0.96) | note (0.51) | note (0.32) | caveat: weight, breathiness; note: pitch, upper, resonance | pitch, upper, resonance | weight, breathiness | - |
| Browser processing on | note (0.22) | note (0.43) | note (1.94) | caveat (3.53) | note (0.50) | caveat | weight | pitch, upper, resonance, breathiness | - |
| Voice Isolation (stand-in) | note (0.07) | note (0.17) | note (2.51) | note (0.81) | caveat (1.46) | fatal | - | pitch, upper, resonance, weight, breathiness | - |
| Band limit (< 8 kHz) | note (0.03) | note (0.15); fatal from 300-3400 Hz | note (0.71); fatal from 4 kHz | note (0.17); fatal from 300-3400 Hz | note (0.10) | caveat: resonance, weight, breathiness; note: pitch, upper | pitch, upper | resonance, weight, breathiness | - |
| No SNR (no pauses) | note (0.01) | note (0.01) | note (0.97) | note (0.24) | note (0.22) | caveat | - | pitch, upper, resonance, weight, breathiness | - |
| Vowels used < 20 | note (1.16) | note (1.74) | caveat (5.56) | not measured (75/75 lost) | note (0.71) | caveat: resonance; note: pitch, upper, weight, breathiness | pitch, upper, resonance, weight (n/a), breathiness | - | - |
| SNR 15-20 dB | note (0.08) | note (0.28) | caveat (4.90) | note (1.23) | fatal (4.49) | note | pitch, upper, weight | - | resonance, breathiness |
| SNR < 15 dB | note (0.16) | note (0.34) | fatal (8.10) | note (1.91) | fatal (6.57) | fatal | resonance, breathiness | pitch, upper, weight | - |

Take-level reading (the worst measure decides if a whole take is dropped): Too quiet and SNR < 15 dB are fatal only through breathiness (and resonance below 15 dB); pitch and weight stay note in both.

## What the evidence says, measure by measure

- **Pitch median** is robust to every simulated problem: P95 at most 0.5 st (noise at 5 dB SNR), far under half of 3.8 st. Exceptions, still note: truncation to one sixth of the text (1.30 st) and the 300-3400 Hz phone band (1.14 st; interval up to 2.29). No recording problem needs to be fatal for pitch.
- **Pitch upper** (90th percentile) is note everywhere except the phone band (P95 20.0 st, fatal: with the 300 Hz high-pass the tracker jumps to harmonics) and the shortest truncation (2.51 st, caveat).
- **Resonance** is fatal below 15 dB measured SNR (bin 10-15: 8.10), caveat at 15-20 dB (4.90), caveat at −65 dBFS and fatal at −70 dBFS (5.75, 7.42), fatal for band edges at 4 kHz and below (13.9 at 4 kHz, 30.9 at 3.4 kHz), note at 5.5 and 7 kHz (1.98, 0.71). Caveat with fewer than 20 vowels (5.56). Control (inaudible noise): 1.40, note.
- **Weight** moves under the WebRTC processing (P95 3.2-3.6 dB, caveat; 2.58 with the high-pass alone, so most of it is the high-pass; LibriSpeech 3.6 vs VCTK 1.1 dB) and in the phone band (22.8 dB, fatal; 8 of 39 lost). Noise moves it by under 2 dB down to 12 dB SNR and in the 10-15 dB bin (1.91); white noise at 10 dB and the < 10 dB bin are caveat (2.71, 3.19). With fewer than 20 vowels it is never measured (75 of 75 lost), so that check has nothing to protect for weight.
- **Breathiness** (CPPS) is the most noise-sensitive measure: fatal from 15-20 dB measured SNR (4.49) and below, caveat even at ≥ 20 dB (2.58, just under the 2.6 dB threshold), caveat at pink 30 dB (1.40, the base of the processing rows). Fatal at −60 dBFS and below (3.03 at −60, where the device floor becomes noise). Caveat under DeepFilterNet3 (1.46; 2.45 when it cleans a 15 dB input) and at 3% clipping (1.32). The clean takes' measured SNR (median 22.7 dB) cannot tell a clean take from one with 25-30 dB of added noise, so the SNR check cannot protect breathiness above about 20 dB.
- **Clipping, gate, noise-reduction fade, automatic gain, no pauses**: note for every measure at every simulated severity (clipping up to 1%, gate to −15 dB under the 95th-percentile frame, fade to 30 dB, gain rise capped to 20 dB), except breathiness at 3% clipping (caveat). These models change the pauses or the loudest peaks; the measures read voiced vowel frames.

## Agreement with bad-recordings.md

Agrees:
- Fewer than 20 vowels: caveat, resonance only (resonance 5.56 caveat; pitch, upper, breathiness note; weight not measured at all).
- SNR < 15 dB fatal: for resonance and breathiness (8.10, 6.57).
- Automatic gain: note for pitch and resonance.
- Band limit: pitch counts (note) for edges down to 3.4 kHz.

Evidence milder than the document (no measure reaches the document's outcome):
- **Clipping** (doc caveat, all): note at 0.2%, 1% and 3% for pitch, resonance and weight; breathiness caveat only at 3%.
- **Sound cut off / gate** (doc caveat, all): note at every severity.
- **Noise-reduction fade** (doc caveat, all): note at every severity.
- **Automatic gain** (doc caveat, weight and breathiness): note (weight 0.51, breathiness 0.32 dB).
- **Browser processing on** (doc caveat, all): note for pitch, resonance and breathiness; caveat for weight only.
- **Voice Isolation** (doc fatal): with the stand-in, note for pitch, resonance and weight; caveat for breathiness. Voice Isolation itself was not measured.
- **Band limit < 8 kHz** (doc caveat for resonance, weight, breathiness): note at 7 and 5.5 kHz; resonance fatal from 4 kHz; weight and pitch upper fatal in the 300-3400 Hz phone band.
- **No SNR** (doc caveat, all): removing the pauses moves nothing (all note); what it hides is the noise, which the SNR rows cover.
- **Too quiet** (doc fatal, all): at −65 dBFS fatal only for breathiness; resonance caveat (fatal at −70); pitch and weight note.
- **SNR < 15 dB** (doc fatal, all): pitch, pitch upper and weight stay note (0.16 st, 0.34 st, 1.91 dB).

Evidence stricter than the document:
- **SNR 15-20 dB** (doc note): breathiness fatal (4.49), resonance caveat (4.90).
- **SNR ≥ 20 dB** (no check): breathiness caveat (2.58).

## Against the uncertainty the app shows

Median |shift| over the half-width of the clean take's shown 95% range, and the share of shifted values outside that range:

| Condition | Pitch median: ratio, outside | Resonance: ratio, outside |
|---|---|---|
| Control (pink 45 dB) | 0.01, 0% | 0.11, 1% |
| Pink 20 dB / 15 dB | 0.04, 0% / 0.07, 0% | 0.58, 29% / 0.90, 45% |
| White 15 dB / 12 dB | 0.06, 0% / 0.09, 0% | 1.38, 62% / 1.74, 71% |
| −65 / −70 dBFS | 0.03, 0% / 0.05, 0% | 0.96, 46% / 1.51, 68% |
| Clipping 0.2% / 3% | 0.00, 0% / 0.02, 0% | 0.17, 3% / 0.67, 30% |
| Gate −25, fade 30, gain +6 | ≤ 0.01, 0% | ≤ 0.12, ≤ 1% |
| WebRTC NS 2 + AGC | 0.05, 0% | 0.36, 7% |
| DeepFilterNet3 100 dB | 0.02, 0% | 0.47, 16% |
| 7 kHz / 4 kHz | 0.01, 0% / 0.02, 0% | 0.07, 1% / 3.37, 86% |
| 300-3400 Hz | 0.40, 21% | 5.58, 89% |
| No pauses | 0.00, 0% | 0.09, 0% |
| First 1/6 / 2/6 of the text | 0.65, 33% / 0.48, 25% | 1.12, 52% / 0.52, 25% |

The pitch range holds under every problem except truncation and the phone band. The resonance range does not cover the bias of noise, low level or a low band edge: where resonance is fatal, 62-89% of the shifted values fall outside the range the app shows, so the shown range is no protection there.

## Older thresholds (10.9 / 2.74 dB, as named in the request)

Only these cells change category: weight under every WebRTC setting and in white 10 dB, white 5 dB, pink 5 dB and the < 10 dB bin (caveat → note); breathiness at pink 30 dB and at 3% clipping (caveat → note). Every check-level category above is the same except Browser processing (weight caveat → note).

## Predictions and outcomes

| Prediction | Outcome |
|---|---|
| Clean usable: pitch, resonance all; breathiness ~85%; weight ~40% | pitch, resonance 76/76 (hit); breathiness 95% (missed, higher); weight 51% (missed, higher) |
| Vowel tokens under 20 in 15-30% of clean takes | 7% (missed, fewer) |
| Fatal: breathiness at measured SNR 15-20 and 10-15 | hit (4.49, 6.57) |
| Fatal: resonance at 10-15 | hit (8.10) |
| Fatal: breathiness and resonance at −65 dBFS | breathiness hit (4.34); resonance missed (caveat 5.75; fatal at −70) |
| Fatal: resonance at 4 kHz, 3.4 kHz, 300-3400 Hz | hit (13.9, 30.9, 24.4) |
| Fatal: pitch upper and weight at 300-3400 Hz | hit (20.0, 22.8) |
| Caveat: weight under WebRTC processing, also high-pass only | hit (3.2-3.6; 2.58) |
| Caveat: breathiness under DeepFilterNet3 | hit (1.46) |
| Note: clipping to 1%; gate, fade, gain; 7 kHz; no pauses | hit |
| Note: pitch median everywhere except the phone band | hit everywhere, and the phone band is note too (1.14; caveat at the interval's upper end) |
| Control: every measure note | hit |

## Limits

- Simulations at 16 kHz on studio (VCTK, synthetic room-tone pauses) and audiobook (LibriSpeech) readings, not phones. The gate, fade and automatic gain models change mainly the pauses; a real phone's processing that also shapes the voice frames can do more.
- Two stand-ins (WebRTC library version, DeepFilterNet3 for Voice Isolation). The Voice Isolation rule keeps its physical detector; how much Apple's model moves the measures is still unmeasured.
- P95 of 76 takes (39 for weight) is about the 4th-largest shift; intervals are wide (shown in every cell). The point estimate decides, as registered.
- Truncated takes share audio with the full take, so the few-vowels shifts understate a separate short reading.
- The SNR rows add stationary noise; babble, music or a TV were not simulated.

## Owner decisions this informs (none taken here)

1. Breathiness needs its own noise rule: the evidence makes breathiness fatal (or breathiness-only caveat, the "scope can be one measure" form) from 15-20 dB measured SNR, and caveat even above 20 dB; the document now has a note there.
2. Too quiet and SNR < 15 dB: fatal for the whole take, or a per-measure scope (breathiness and resonance), since pitch and weight hold.
3. Clipping, gate, fade, automatic gain, no SNR: the evidence supports note instead of caveat (within the simulated severities).
4. Band limit: note at 5.5-7 kHz, fatal for resonance from 4 kHz (a second limit near 5 kHz), fatal for pitch upper and weight in a phone band.
5. Browser processing: weight-only caveat.

## Tables (score.py output, confirm)

Takes 76 ({'librispeech M': 13, 'librispeech F': 15, 'vctk F': 32, 'vctk M': 16}); clean takes analysed 76; usable on the clean take: pitch 76, upper 76, var 76, res 76, weight 39, breath 72.
Vowel tokens used on the clean takes: median 34, 10th pct 22, share under 20 7%.

Cell: P95 of |shift| [95% speaker-bootstrap interval] category; lost = measure usable on the reference, not after.

#### control

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| pink 45 dB | clean | 22.8 | 0.04 [0.02, 0.04] note | 0.09 [0.05, 0.21] note | 0.27 [0.09, 0.69] - | 1.40 [0.75, 1.72] note | 0.38 [0.26, 0.44] note (lost 1/39) | 0.38 [0.15, 0.48] note |

#### noise

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| white 30 dB | clean | 22.1 | 0.06 [0.04, 0.10] note | 0.16 [0.13, 0.25] note | 0.60 [0.26, 0.79] - | 3.82 [2.62, 4.53] caveat | 0.87 [0.52, 1.24] note (lost 4/39) | 2.01 [1.86, 2.24] caveat (lost 1/72) |
| white 25 dB | clean | 21.0 | 0.07 [0.05, 0.09] note | 0.19 [0.15, 0.23] note | 0.72 [0.38, 0.97] - | 4.40 [3.17, 6.93] caveat | 1.27 [0.68, 1.35] note (lost 2/39) | 3.10 [2.83, 3.24] fatal (lost 2/72) |
| white 20 dB | clean | 18.7 | 0.08 [0.05, 0.10] note | 0.31 [0.17, 0.36] note | 0.76 [0.41, 0.92] - | 6.18 [4.45, 7.82] caveat | 1.29 [0.97, 1.81] note (lost 4/39) | 4.47 [3.97, 4.55] fatal (lost 2/72) |
| white 15 dB | clean | 14.7 | 0.11 [0.08, 0.17] note | 0.30 [0.21, 0.44] note | 0.58 [0.34, 0.81] - | 7.03 [5.80, 10.35] caveat | 1.71 [1.30, 2.05] note (lost 4/39) | 5.94 [5.58, 6.09] fatal (lost 1/72) |
| white 12 dB | clean | 12.0 | 0.15 [0.13, 0.21] note | 0.37 [0.20, 0.42] note | 0.78 [0.55, 0.85] - | 10.19 [7.67, 14.09] fatal | 1.99 [1.78, 3.28] note (lost 3/39) | 6.75 [6.37, 7.15] fatal (lost 2/72) |
| white 10 dB | clean | 10.1 | 0.20 [0.13, 0.25] note | 0.31 [0.19, 0.70] note | 0.78 [0.67, 0.84] - | 9.34 [7.90, 13.90] fatal | 2.71 [2.08, 3.28] caveat (lost 6/39) | 7.48 [7.02, 7.77] fatal (lost 2/72) |
| white 5 dB | clean | 5.4 | 0.37 [0.31, 0.52] note | 0.49 [0.28, 0.58] note | 1.09 [0.76, 1.46] - | 12.33 [10.42, 16.31] fatal | 3.93 [2.26, 4.79] caveat (lost 7/39) | 8.84 [8.33, 9.16] fatal (lost 2/72) |
| pink 30 dB | clean | 22.2 | 0.06 [0.04, 0.10] note | 0.18 [0.11, 0.26] note | 0.48 [0.23, 0.69] - | 1.96 [1.63, 2.73] note | 0.63 [0.51, 0.77] note (lost 2/39) | 1.40 [1.06, 1.80] caveat (lost 1/72) |
| pink 25 dB | clean | 21.1 | 0.08 [0.04, 0.11] note | 0.19 [0.13, 0.30] note | 0.70 [0.36, 0.78] - | 2.75 [1.64, 3.72] note | 0.66 [0.52, 0.76] note (lost 3/39) | 2.21 [1.86, 2.77] caveat |
| pink 20 dB | clean | 18.7 | 0.08 [0.06, 0.09] note | 0.30 [0.14, 0.35] note | 0.58 [0.35, 0.76] - | 4.49 [2.60, 5.81] caveat | 0.95 [0.72, 1.25] note (lost 4/39) | 3.57 [3.21, 3.84] fatal (lost 1/72) |
| pink 15 dB | clean | 14.6 | 0.13 [0.11, 0.17] note | 0.39 [0.17, 0.69] note | 0.69 [0.51, 0.83] - | 5.45 [3.42, 6.80] caveat | 1.21 [0.96, 2.09] note (lost 4/39) | 5.15 [4.57, 5.24] fatal (lost 2/72) |
| pink 12 dB | clean | 12.0 | 0.22 [0.15, 0.26] note | 0.38 [0.22, 0.62] note | 0.82 [0.59, 0.95] - | 6.03 [4.34, 7.49] caveat | 1.91 [1.25, 2.31] note (lost 6/39) | 6.06 [5.61, 6.37] fatal (lost 2/72) |
| pink 10 dB | clean | 10.2 | 0.28 [0.18, 0.29] note | 0.44 [0.24, 0.61] note | 0.71 [0.59, 0.97] - | 6.85 [5.37, 8.66] caveat | 1.88 [1.64, 2.68] note (lost 6/39) | 6.64 [6.40, 6.79] fatal (lost 2/72) |
| pink 5 dB | clean | 5.4 | 0.49 [0.37, 1.00] note | 0.48 [0.37, 0.63] note | 1.09 [0.71, 1.23] - | 7.98 [6.58, 11.79] fatal | 2.92 [1.94, 3.72] caveat (lost 11/39) | 8.40 [7.96, 8.59] fatal (lost 2/72) |

#### quiet

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| -45 dBFS | clean | 22.7 | 0.03 [0.02, 0.09] note | 0.15 [0.05, 0.22] note | 0.19 [0.09, 0.69] - | 2.13 [1.55, 3.01] note | 0.60 [0.48, 0.74] note (lost 4/39) | 0.79 [0.61, 1.46] note |
| -55 dBFS | clean | 22.2 | 0.08 [0.05, 0.10] note | 0.23 [0.16, 0.31] note | 0.70 [0.26, 0.94] - | 3.39 [2.53, 4.09] note | 0.74 [0.55, 1.10] note (lost 2/39) | 1.95 [1.81, 2.37] caveat (lost 2/72) |
| -60 dBFS | clean | 21.1 | 0.07 [0.05, 0.10] note | 0.26 [0.14, 0.33] note | 0.47 [0.24, 0.72] - | 4.25 [3.29, 5.79] caveat | 0.88 [0.75, 0.98] note (lost 3/39) | 3.03 [2.81, 3.56] fatal (lost 2/72) |
| -65 dBFS | clean | 18.8 | 0.10 [0.06, 0.16] note | 0.20 [0.15, 0.38] note | 0.72 [0.34, 1.09] - | 5.75 [4.51, 6.92] caveat | 1.18 [1.05, 1.67] note (lost 3/39) | 4.34 [4.08, 4.41] fatal (lost 2/72) |
| -70 dBFS | clean | 15.0 | 0.12 [0.07, 0.16] note | 0.30 [0.23, 0.51] note | 0.66 [0.44, 0.83] - | 7.42 [5.93, 10.47] fatal | 1.66 [1.33, 1.79] note (lost 4/39) | 5.87 [5.45, 6.03] fatal (lost 2/72) |

#### clipping

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| 0.01% samples | clean | 22.7 | 0.00 [0.00, 0.01] note | 0.00 [0.00, 0.01] note | 0.00 [0.00, 0.01] - | 0.31 [0.25, 0.65] note | 0.17 [0.05, 0.34] note | 0.10 [0.06, 0.13] note |
| 0.05% samples | clean | 22.9 | 0.01 [0.00, 0.03] note | 0.01 [0.00, 0.02] note | 0.01 [0.00, 0.04] - | 0.98 [0.61, 1.58] note | 0.30 [0.14, 0.33] note (lost 1/39) | 0.15 [0.11, 0.17] note |
| 0.2% samples | clean | 23.1 | 0.01 [0.01, 0.02] note | 0.03 [0.01, 0.09] note | 0.03 [0.01, 0.12] - | 1.19 [0.91, 1.78] note | 0.50 [0.34, 0.88] note (lost 1/39) | 0.24 [0.21, 0.37] note |
| 1% samples | clean | 22.2 | 0.04 [0.02, 0.07] note | 0.13 [0.05, 0.29] note | 0.15 [0.06, 0.20] - | 2.54 [2.12, 3.24] note | 0.85 [0.62, 1.08] note (lost 2/39) | 0.64 [0.58, 0.84] note |
| 3% samples | clean | 22.1 | 0.08 [0.04, 0.12] note | 0.21 [0.12, 0.35] note | 0.20 [0.07, 0.31] - | 3.63 [2.80, 5.25] note | 1.90 [1.02, 2.28] note (lost 3/39) | 1.32 [1.19, 1.64] caveat (lost 1/72) |

#### base

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| pink 30 dB | clean | 22.1 | 0.05 [0.03, 0.08] note | 0.15 [0.12, 0.21] note | 0.45 [0.19, 0.73] - | 1.79 [1.38, 2.76] note | 0.52 [0.44, 0.74] note (lost 4/39) | 1.34 [1.05, 1.87] caveat |

#### gate

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| -30 dB re p95 | base30 | 22.2 | 0.03 [0.02, 0.07] note | 0.04 [0.02, 0.09] note | 0.03 [0.01, 0.04] - | 1.07 [0.58, 1.39] note | 0.31 [0.15, 0.75] note | 0.19 [0.15, 0.29] note |
| -25 dB re p95 | base30 | 22.7 | 0.04 [0.03, 0.08] note | 0.09 [0.04, 0.16] note | 0.07 [0.04, 0.12] - | 1.02 [0.58, 1.42] note | 0.41 [0.23, 0.67] note | 0.23 [0.16, 0.46] note |
| -20 dB re p95 | base30 | 25.1 | 0.06 [0.05, 0.10] note | 0.16 [0.10, 0.19] note | 0.28 [0.11, 0.38] - | 1.10 [0.82, 1.59] note | 0.42 [0.24, 0.59] note | 0.28 [0.21, 0.40] note (lost 1/72) |
| -15 dB re p95 | base30 | 27.1 | 0.08 [0.06, 0.11] note | 0.22 [0.16, 0.34] note | 0.40 [0.15, 0.68] - | 1.44 [0.88, 1.85] note | 0.45 [0.34, 0.78] note | 0.44 [0.27, 0.65] note |

#### nr-fade

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| 6 dB | base30 | 22.5 | 0.02 [0.01, 0.03] note | 0.05 [0.03, 0.08] note | 0.02 [0.01, 0.05] - | 0.63 [0.37, 1.11] note | 0.13 [0.08, 0.21] note | 0.11 [0.06, 0.29] note |
| 12 dB | base30 | 22.7 | 0.03 [0.02, 0.07] note | 0.12 [0.05, 0.17] note | 0.06 [0.03, 0.12] - | 0.97 [0.70, 1.05] note | 0.14 [0.08, 0.26] note | 0.19 [0.13, 0.41] note |
| 20 dB | base30 | 22.8 | 0.03 [0.03, 0.06] note | 0.13 [0.05, 0.19] note | 0.18 [0.05, 0.45] - | 1.01 [0.74, 1.39] note | 0.63 [0.18, 0.86] note | 0.21 [0.15, 0.40] note |
| 30 dB | base30 | 22.9 | 0.04 [0.03, 0.08] note | 0.14 [0.07, 0.19] note | 0.18 [0.06, 0.46] - | 1.03 [0.66, 1.39] note | 0.46 [0.18, 0.87] note (lost 1/36) | 0.22 [0.15, 0.41] note |

#### auto-volume

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| +3 dB max | base30 | 19.4 | 0.03 [0.02, 0.11] note | 0.09 [0.05, 0.18] note | 0.12 [0.04, 0.39] - | 0.92 [0.75, 1.47] note | 0.58 [0.34, 0.78] note (lost 1/36) | 0.26 [0.16, 0.35] note |
| +6 dB max | base30 | 17.6 | 0.03 [0.02, 0.18] note | 0.13 [0.06, 0.30] note | 0.19 [0.06, 0.37] - | 0.96 [0.78, 1.24] note | 0.51 [0.39, 0.83] note (lost 2/36) | 0.32 [0.21, 0.38] note |
| +12 dB max | base30 | 13.3 | 0.05 [0.02, 0.18] note | 0.14 [0.09, 0.32] note | 0.19 [0.07, 0.42] - | 0.97 [0.83, 1.28] note | 0.53 [0.39, 0.89] note (lost 2/36) | 0.28 [0.19, 0.34] note |
| +20 dB max | base30 | 7.4 | 0.05 [0.03, 0.15] note | 0.18 [0.12, 0.35] note | 0.19 [0.07, 0.41] - | 1.14 [0.79, 1.35] note | 0.53 [0.33, 0.95] note (lost 3/36) | 0.27 [0.20, 0.32] note (lost 1/72) |

#### browser

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| WebRTC NS 1 | base30 | 28.3 | 0.24 [0.14, 0.30] note | 0.42 [0.20, 0.85] note | 0.73 [0.41, 1.12] - | 1.81 [1.46, 2.55] note | 3.57 [1.96, 4.09] caveat (lost 1/36) | 0.48 [0.42, 0.57] note (lost 1/72) |
| WebRTC NS 2 | base30 | 28.5 | 0.21 [0.12, 0.30] note | 0.44 [0.19, 0.89] note | 0.97 [0.52, 1.23] - | 2.16 [1.80, 2.65] note | 3.40 [1.94, 3.63] caveat (lost 2/36) | 0.54 [0.37, 0.67] note (lost 1/72) |
| WebRTC NS 3 | base30 | 28.3 | 0.25 [0.11, 0.35] note | 0.50 [0.32, 1.52] note | 1.31 [0.64, 1.68] - | 2.75 [1.94, 3.04] note | 3.39 [1.61, 3.48] caveat (lost 1/36) | 0.54 [0.40, 0.73] note (lost 1/72) |
| WebRTC NS 4 | base30 | 28.1 | 0.24 [0.14, 0.35] note | 0.54 [0.35, 1.48] note | 1.34 [0.69, 1.80] - | 2.59 [1.93, 3.54] note | 3.18 [1.88, 3.97] caveat (lost 1/36) | 0.62 [0.47, 0.88] note (lost 1/72) |
| WebRTC high-pass only | base30 | 27.3 | 0.16 [0.08, 0.23] note | 0.37 [0.21, 0.67] note | 0.42 [0.32, 0.62] - | 0.98 [0.63, 1.39] note | 2.58 [1.51, 3.00] caveat (lost 1/36) | 0.24 [0.19, 0.29] note |
| WebRTC AGC | base30 | 26.9 | 0.17 [0.08, 0.24] note | 0.38 [0.20, 0.68] note | 0.42 [0.31, 0.62] - | 1.14 [0.75, 1.44] note | 2.69 [1.32, 3.00] caveat (lost 2/36) | 0.27 [0.20, 0.33] note |
| WebRTC NS 2 + AGC | base30 | 28.5 | 0.22 [0.12, 0.30] note | 0.43 [0.21, 0.83] note | 0.98 [0.51, 1.24] - | 1.94 [1.49, 2.73] note | 3.53 [1.73, 3.80] caveat (lost 2/36) | 0.50 [0.36, 0.59] note (lost 1/72) |

#### voice-isolation

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| DFN3 12 dB | base30 | 24.3 | 0.05 [0.03, 0.09] note | 0.20 [0.11, 0.33] note | 0.48 [0.20, 1.03] - | 1.80 [1.55, 2.69] note | 0.62 [0.49, 0.80] note (lost 1/36) | 0.84 [0.69, 1.47] note |
| DFN3 24 dB | base30 | 24.4 | 0.07 [0.04, 0.12] note | 0.15 [0.10, 0.21] note | 0.37 [0.26, 1.24] - | 2.10 [1.67, 3.20] note | 0.74 [0.64, 0.77] note (lost 1/36) | 1.25 [0.91, 1.76] note |
| DFN3 100 dB | base30 | 23.8 | 0.07 [0.04, 0.18] note | 0.17 [0.11, 0.21] note | 0.44 [0.28, 1.36] - | 2.51 [1.90, 5.07] note | 0.81 [0.67, 0.97] note (lost 1/36) | 1.46 [1.06, 2.30] caveat |
| DFN3 100 dB +pf | base30 | 24.1 | 0.07 [0.04, 0.21] note | 0.19 [0.14, 0.25] note | 0.47 [0.26, 0.99] - | 2.66 [2.29, 5.85] note | 0.91 [0.72, 1.29] note (lost 1/36) | 1.64 [1.08, 2.51] caveat |
| DFN3 100 dB, pink 15 dB in | clean | 21.3 | 0.15 [0.08, 0.30] note | 0.38 [0.31, 0.52] note | 0.60 [0.37, 0.74] - | 2.99 [2.39, 3.85] note | 0.99 [0.78, 1.67] note (lost 1/39) | 2.45 [2.22, 2.86] caveat |

#### band-limit

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| 7 kHz | clean | 22.7 | 0.03 [0.02, 0.06] note | 0.15 [0.08, 0.26] note | 0.20 [0.09, 0.35] - | 0.71 [0.44, 1.05] note | 0.17 [0.11, 0.37] note (lost 1/39) | 0.10 [0.08, 0.15] note |
| 5.5 kHz | clean | 22.7 | 0.04 [0.03, 0.07] note | 0.14 [0.10, 0.19] note | 0.20 [0.07, 0.35] - | 1.98 [1.41, 2.58] note | 0.45 [0.27, 0.68] note (lost 3/39) | 0.25 [0.18, 0.37] note (lost 1/72) |
| 4 kHz | clean | 22.1 | 0.08 [0.04, 0.09] note | 0.17 [0.13, 0.31] note | 0.45 [0.17, 0.88] - | 13.92 [11.09, 18.35] fatal | 0.84 [0.67, 1.26] note (lost 2/39) | 0.31 [0.23, 0.58] note |
| 3.4 kHz | clean | 22.0 | 0.05 [0.04, 0.07] note | 0.24 [0.16, 0.39] note | 0.32 [0.20, 0.75] - | 30.94 [27.71, 33.68] fatal | 1.28 [0.92, 2.26] note (lost 1/39) | 0.45 [0.37, 0.73] note |
| 300-3400 Hz | clean | 27.8 | 1.14 [0.81, 2.29] note | 20.00 [11.60, 22.10] fatal | 6.02 [3.79, 6.87] - | 24.42 [21.17, 29.22] fatal | 22.81 [20.76, 23.67] fatal (lost 8/39) | 0.72 [0.56, 0.91] note |

#### no-pauses

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| sentences abutted | clean | 21.3 | 0.01 [0.00, 0.01] note | 0.01 [0.00, 0.08] note | 0.04 [0.01, 0.12] - | 0.97 [0.60, 1.20] note | 0.24 [0.09, 0.33] note (lost 1/16) | 0.22 [0.14, 0.40] note |

#### few-vowels

| Condition | ref | SNR (measured, median) | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|---|---|
| first 1/6 of the units | clean | 24.4 | 1.30 [0.83, 1.95] note (lost 7/76) | 2.51 [1.25, 3.39] caveat (lost 7/76) | 1.50 [1.26, 1.56] - (lost 7/76) | 6.32 [4.32, 9.51] caveat (lost 1/76) | lost 39/39 | 0.40 [0.17, 0.40] note (lost 67/72) |
| first 2/6 of the units | clean | 23.7 | 1.32 [0.66, 1.61] note (lost 1/76) | 1.85 [1.06, 3.80] note (lost 1/76) | 1.29 [1.06, 1.54] - (lost 1/76) | 3.63 [2.70, 5.42] note (lost 1/76) | 0.60 [0.16, 0.62] note (lost 37/39) | 0.58 [0.46, 0.61] note (lost 57/72) |
| first 3/6 of the units | clean | 22.8 | 0.95 [0.72, 1.26] note | 1.50 [0.72, 3.37] note | 0.90 [0.53, 1.16] - | 2.79 [2.31, 6.53] note | 0.31 [0.08, 0.37] note (lost 33/39) | 0.69 [0.59, 0.91] note (lost 21/72) |
| first 4/6 of the units | clean | 23.1 | 0.72 [0.49, 0.97] note | 1.25 [0.69, 2.84] note | 0.43 [0.32, 0.54] - | 1.70 [1.23, 2.26] note | 0.37 [0.20, 0.45] note (lost 19/38) | 0.63 [0.40, 0.66] note (lost 9/71) |

#### Measured SNR bins (all noise conditions, vs clean)

| Bin | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|
| 10-15 | 0.16 [0.14, 0.21] note | 0.34 [0.25, 0.44] note | 0.72 [0.67, 0.80] - | 8.10 [7.10, 10.06] fatal | 1.91 [1.74, 2.06] note (lost 23/184) | 6.57 [6.37, 6.68] fatal (lost 10/347) |
| 15-20 | 0.08 [0.06, 0.09] note | 0.28 [0.23, 0.33] note | 0.70 [0.53, 0.76] - | 4.90 [4.20, 5.65] caveat | 1.23 [0.92, 1.33] note (lost 12/119) | 4.49 [4.30, 4.94] fatal (lost 5/255) |
| < 10 | 0.39 [0.32, 0.47] note | 0.49 [0.42, 0.54] note | 1.19 [1.01, 1.37] - | 10.63 [9.04, 12.06] fatal | 3.19 [2.31, 3.72] caveat (lost 20/127) | 8.50 [8.25, 8.69] fatal (lost 5/212) |
| >= 20 | 0.07 [0.06, 0.10] note | 0.18 [0.14, 0.21] note | 0.52 [0.35, 0.65] - | 3.10 [2.69, 3.43] note | 0.77 [0.67, 1.11] note (lost 11/116) | 2.58 [2.22, 2.87] caveat (lost 2/194) |

#### Vowel tokens used (truncated takes, vs the full clean take)

| Bin | Pitch median (st) | Pitch upper (st) | Pitch variability (st) | Resonance (%) | Weight (dB) | Breathiness (dB) |
|---|---|---|---|---|---|---|
| 20-39 | 0.94 [0.75, 1.26] note | 2.83 [0.85, 3.84] caveat | 1.03 [0.41, 1.23] - | 2.56 [1.91, 2.90] note | 0.44 [0.29, 0.62] note (lost 53/76) | 0.62 [0.52, 0.64] note |
| 40-59 | 0.15 [0.08, 0.16] note | 0.32 [0.19, 0.34] note | 0.19 [0.11, 0.20] - | 0.67 [0.15, 0.70] note | 0.14 [0.09, 0.14] note | 0.34 [0.15, 0.35] note |
| < 20 | 1.16 [0.81, 1.63] note (lost 7/195) | 1.74 [1.24, 2.70] note (lost 7/195) | 1.41 [1.13, 1.51] - (lost 7/195) | 5.56 [3.96, 7.69] caveat (lost 1/195) | lost 75/75 | 0.71 [0.56, 1.09] note (lost 153/179) |

