# Results: live pitch round 4, a calmer line that is also accurate (2026-12-22)

Pre-registration: `prereg-live-pitch-round4.md` (commit d098dcb). Results are added here as they come out.

## Explore (12 fresh LibriSpeech speakers, 6 F + 6 M; DEMAND channel 12; run [50970322724](https://github.com/vocalotl/vocalotl/actions/runs/50970322724), commit d098dcb)
`results4_explore.json` sha256 `39a2d36f…` (artifact `livepitch4-explore`). App default = comparator (parity): true.

Accuracy on clean read speech against offline pYIN, over frames both call voiced:

| | rms (cents) | median abs | within 50 cents | best delay within 30 ms: rms / median / within 50 | frames |
|---|---|---|---|---|---|
| Shipped | 27.7 | 0.0 | 99.9 % | 27.7 / 0.0 / 99.9 % | 36073 |
| **P5** (the proposal) | 40.2 | 6.0 | 96.7 % | 40.2 / 6.0 / 96.7 % | 32435 |
| P2 | 46.5 | 11.2 | 91.4 % | 46.4 / 10.6 / 91.5 % | 32435 |
| **P10** (picked) | 37.6 | 3.5 | 98.0 % | 37.6 / 3.5 / 98.0 % | 32431 |
| C+ (part C's smoothing, floor first) | 99.5 | 35.7 | 62.1 % | 65.7 / 14.9 / 86.0 % | 32437 |
| Limit (A1 / A2 / A3) | <= 42.7 | <= 10.0 | >= 94.9 % | reported | |

Round 3's checks and the rest:

| | Jitter | Step / glide lag | Added | Leap lag | Jumps / min clean / 20 dB | Off-ref / min | Noise drawn as voice | Missed voice clean / 30 / 20 / 10 dB | rms 20 dB | Checks |
|---|---|---|---|---|---|---|---|---|---|---|
| Shipped | 5.1 | 10 / -1 ms | 0 | 90 ms | 8.43 / 18.91 | 0.09 | 20.0 % | 5.3 / 8.4 / 10.9 / 19.7 % | 140 | – |
| P5 | 4.2 | 20 / 2 | 2 | 90 | 1.78 / 2.43 | 0.19 | 6.6 % | 14.9 / 16.2 / 22.3 / 44.5 % | 50 | all pass |
| P2 | 3.6 | 20 / 4 | 10 | 90 | 1.69 / 2.25 | 0.19 | 6.6 % | same | 55 | fail A1-A3 |
| **P10** | 4.5 | 10 / 1 | 1 | 90 | 1.78 / 2.43 | 0.19 | 6.6 % | 14.9 / 16.2 / 22.3 / 44.5 % | 48 | **all pass** |
| C+ | 2.5 | 45 / 22 | 30 | 90 | 1.31 / 1.87 | 0.94 | 6.6 % | same | 95 | fail A1-A3 |
| Part C as scored (report) | 2.5 | 45 / 22 | 30 | 90 | 1.31 / 1.97 | 0.94 | 6.7 % | same | 95 | (fails A1-A3) |
| P5 without `floorFirst` (report) | 4.2 | 20 / 2 | 2 | 90 | 1.78 / 2.53 | 0.19 | 6.7 % | same | 50 | (all pass) |

Onset false-octave flags: shipped 3.0 %, every gated row 0.0 %. Onset octave errors drawn: shipped 19.0 %, every gated row 40.4 %
(reported; the seeded start takes the new run's own median as the octave reference).

**Rule:** P5 and P10 pass every check; both have 1.78 jumps a minute on clean speech, so the lower clean rms decides: **P10** (no
median, One Euro 0.5 Hz, beta 10). Against the predictions: shipped rms 27.7 (predicted 25-40), median abs 0.0 (predicted 4-12: the
streamed line equals offline pYIN on most frames of real speech too), within 50 cents 99.9 % (90-97); P5 rms +12.5 (predicted +5 to
+15), median +6.0 (+2 to +7), within 50 -3.2 points (-1 to -4); clean jumps 1.78 (2-6); noise drawn 6.6 % (1-5 %); missed voice +9.6
points clean (+6 to +10), +11.4 at 20 dB (+8 to +12). The pick was P10 (predicted 30 %; P5 45 %). The best-alignment figures equal
the plain ones for P2-P10: their error is no longer lag (for C+ it still is: 99.5 to 65.7). `floorFirst` moved noise drawn as voice
by 0.1 point and nothing else on this set.

**Deviation (before the freeze):** after the explore run, `crates/dsp` changed on main (a7d3f43, an integer underflow fix in
`resample_poly`; its commit says release output is bit-identical). The WASM binary differs; the rehearsal's synthetic output (the
48 kHz fake-microphone items included) is identical with both builds. Frozen on the new tree (`dspTree` 2b2523622aac), which is what
the confirm run and the app use.

Frozen for confirm: `bench/livepitch/frozen4.json` (P10; sha256 of the 11 files of the pre-registration; `crates/dsp` tree).
