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

## Confirm (scored once)

Round 4 confirm run (scored once): 50974140710

24 fresh LibriSpeech speakers (12 F, 12 M), DEMAND channel 12 confirm environments, run
[50974140710](https://github.com/vocalotl/vocalotl/actions/runs/50974140710) (commit 6de3f6e; frozen code hashes and `crates/dsp`
tree matched; run attempt 1). `results4_confirm.json` sha256 `ab3744d1…` (artifact `livepitch4-confirm`). App default = comparator:
true.

| Check | Shipped | **P10 (frozen)** | Limit | |
|---|---|---|---|---|
| 1 added latency | 0 ms | 1 ms | <= 80 | pass |
| 2 step / glide lag | 10 / -2 ms | 10 / -1 ms | <= 150 | pass |
| 3 jitter | 5.0 cents | 4.5 | below | pass |
| 4 on-screen jumps, clean | 11.83 a minute | 1.16 | below | pass |
| 5 on-screen jumps, 20 dB SNR | 17.91 | 1.69 | below | pass |
| 6 off-reference, clean | 0.00 a minute | 0.10 | <= shipped + 1 | pass |
| 7 noise alone drawn as voice | 9.3 % | 1.2 % | below | pass |
| 10 octave leap lag | 100 ms | 100 ms | <= 150 | pass |
| **A1** rms error, clean | 21.1 cents | **34.3** | <= 36.1 | pass (by 1.8 cents) |
| **A2** median absolute error, clean | 0.0 | 3.4 | <= 10.0 | pass |
| **A3** within 50 cents, clean | 99.97 % | 98.2 % | >= 94.97 % | pass |
| Missed voice, clean (reported) | 4.1 % | 17.2 % | | **+13.1 points** |
| Missed voice, 30 / 20 / 10 dB | 8.8 / 12.1 / 19.9 % | 19.4 / 24.2 / 38.1 % | | +10.6 / **+12.1** / +18.2 |

**Decision: ship P10** (no running median, One Euro 0.5 Hz, beta 10, part C's gate with `floorFirst`): every check passes.

Also reported (deciding nothing):
- Best alignment within 30 ms: shipped 20.9 / 0.0 / 99.9 %, P10 34.2 / 3.4 / 98.1 % (one speaker of 24 aligned at 10 ms; the
  error is not lag).
- At 20 dB SNR: rms shipped 213.9, P10 97.2 cents; median 0.2 and 3.7; within 50 cents 97.6 and 97.9 %. At 30 / 10 dB: rms 147 / 251
  shipped, 38 / 109 P10.
- Flagged frames a minute, clean: 114.7 shipped, 29.2 P10. Onset false-octave flags 7.2 % and 0.0 %; onset octave errors drawn
  19.0 % and 28.5 % (the gate's seeded start takes the new run's own median as the octave reference).
- The other rows, same data: P5 fails A1 (36.9 cents > 36.1); P2 fails A1-A3 (42.8 / 10.5 / 92.3 %); C+ and part C as scored fail
  A1-A3 (89.8 / 31.3 / 66.9 %; best alignment 58.9); P5 without `floorFirst` gives P5's figures to the first decimal.

Against the predictions: shipped rms 21.1 (predicted 25-40), median 0.0 (4-12), within 50 99.97 % (90-97); P10 rms +13.2 over shipped
(predicted +3 to +12: a little worse), clean jumps 1.16 a minute (predicted about 2.5-8: calmer), noise drawn 1.2 % (1-5 %), missed
voice +13.1 points clean (predicted, for P5, +6 to +10) and +12.1 at 20 dB (+8 to +12): more voice is lost than predicted. Passes
every check (predicted 55 %; the likeliest failure named was A1 by a few cents, which it passed by 1.8 cents).

## Shipped
`app/src/lib/livepitch.ts` `SETTINGS` = P10 (`GATE_DB` 10, `GATE_RUN` 8, `GATE_FLOOR_S` 1, `GATE_FLOOR_RUN` 5, seeded, `floorFirst`, no
median, `ONE_EURO` 0.5 Hz / beta 10, `HOLD_OCT` 8, `OCT_REF_S` 0.4); round 2's settings kept as `ROUND2` for the harness and the tests
of the tracker and the octave logic. `CANDIDATE` (round 1) is pinned to its own floor rules so it does not inherit the new ones.
Tests that fail on the old settings and pass: `shipped settings are round 4's frozen candidate (bench/livepitch/frozen4.json)`,
`shipped: synthetic white, pink and brown noise (3 seeds, RMS 0.003, 0.01 and 0.05, 10 s each) draws nothing in Node`, `shipped: a
voice already sounding when the microphone opens is drawn after its first pause`; and `floorFirst: nothing is shown before the noise
floor exists ...`, which fails without the option.

### E2e counts (fake microphone, headless Chromium; each on a build made for it, a `vite preview` started for it on an unused port, the served `index.html` and main script checked against the build by sha256, the server stopped after)
- **Room noise** (`live.spec.ts`, white, pink and brown at RMS 0.01, frames 0-900 drawn in under 0.8 %, the first second
  included; then a voice over it is read), 40 a kind at 12 workers:
  - P5 build before registration: 120 of 120; P10 build: 120 of 120;
  - final build: first count **112 of 120**: the noise part passed in all 120; 8 runs (5 brown, 3 white) timed out waiting
    8 s for the voice's reading afterwards, while another session's e2e run held the 4-core box at a load average of 33-40;
    second count on a fresh server: **120 of 120** (load 6 to 29 during it). The 8 timeouts are put down to the load, not proven.
- **`speech-like syllables`** (`live.spec.ts`), 150 at 12 workers:
  - shipped (round 2) build: **4 of 150 failed**, each with one dotted run. Diagnosis on 2 more × 150 runs of a copy that logs
    frames (5 and 9 runs with a dotted run): the 254 Hz syllable's last counted frame reads 280-286 Hz (the tracker at the abrupt
    offset), the next syllable (150 Hz) is 10.8-11.1 st from it, within the 1.5 st octave tolerance, and is flagged until 8
    frames make a leap. This is the transient-reference fault round 3's part A aimed at.
  - P10 build: **0 of 150**; final build: **0 of 150**. On the gated line the new run is held 80 ms and its start is seeded from
    the median of its own readings, which becomes the octave reference, so the transient before the pause is not the reference.
    The fault is gone from the shipped line; its counterpart is the onset octave errors drawn (28.5 % of their frames against
    19.0 % on confirm). The test is unchanged.
- **Other live tests on the gated line.** With the gate, a voice is drawn only after the room has been heard for 50 ms. Tests
  that set the voice at the moment Listening shows now wait for 10 frames of the room first (`voice.room()`, 12 places in
  `live.spec.ts`, `live-fixes.spec.ts`, `offline.spec.ts`); a new test, `a voice already sounding when the microphone opens is drawn
  after its first pause`, states the cost. `live: reads a steady voice ...` failed 24 of 60 at 12 workers. The cause: the smoothed
  line of the steady test tone is exactly flat, a path 0 px high, which Playwright counts as hidden. The test now asks for a solid
  run longer than 2 px that is not CSS-hidden: 60 of 60.
- Final build, `live`, `live-breath`, `live-fixes`, `offline`, `goals`, `nav`, `qa2`, `uiaudit` and `privacy` specs at 4 workers:
  150 passed, 2 failed. The 2 (`privacy.spec.ts` reference clips, and no CSP violation while playing a reference clip) fail the same
  way on a fresh build of main: the clips are not on this box.

## Review, 2026-12-22 (after the ship)
An independent review of the round. Nothing above is edited; no confirm data was read or scored again.

**How to read the result.**
- **A1 passed narrowly:** 34.3 cents against a limit of 36.1, by 1.8 cents. In squared error that is about 5 octave-error frames of the 59,814
  counted. A1-A3 also measure distance from the offline tracker (pYIN on the same audio), not true accuracy: where offline pYIN is
  wrong, agreeing with it counts as correct.
- **The dsp changed between confirm and ship:** commits f6f607f and 024cd10 (live breathiness and live resonance, both in `crates/dsp`)
  reached main after the confirm commit and before 334651a, so the shipped WASM is not the frozen `dspTree`. According to the
  review, the pitch output of the two builds is identical on 13,924 synthetic frames.
- **Two tests do not guard this change:** the white-noise e2e and the steady-voice e2e pass on the old (round 2) build too, so a pass of
  either says nothing about the gate.

**Fault found: the wait for the noise floor had no limit (High).** A voice already sounding when the microphone opens was never drawn
until its first pause, nor was speech over a steady hum. Fixed by a 1 s cap (`Settings.floorWaitS`), with the criteria registered
before the code (the amendment of 2026-12-22 in `prereg-live-pitch-round4.md`, commit fd0949d). Outcome, one run of
`bench/livepitch/floor_wait.ts` and the e2e counts:

| Criterion | Outcome | Without the cap | |
|---|---|---|---|
| K1 held 120, 200, 220 Hz vowels and a legato vibrato phrase, 5, 10 and 30 s (12 items) | first drawn frame 100 in every item; 100.0 % of frames from 1.10 s counted; 100.0 % of them within 100 cents | 0 frames drawn in every item | pass |
| K2 syllables over 100, 120, 180 Hz hum at -60, -50, -40 dBFS (9 items) | 77 of 77 syllables drawn in every item | 0 of 77 in every item | pass |
| K3 room-noise e2e, 40 runs each of white, pink and brown (fresh server, build checked, 12 workers); the Node noise test | 120 of 120 under 0.8 %; nothing drawn in Node | | pass |
| K4 `fixture.wav`, `mic.wav`, syllables after 0.5 s of room noise | every frame and revision identical (4404, 4404 and 2996 frames) | | pass |

**P10 with the cap has not been scored on real voices.** That it does no harm there is inferred from P5 with and without `floorFirst`
in the artifacts of this round, on items where a floor forms early (the amendment says why this is weak evidence).

Known and accepted: a steady hum with no pause in it is drawn as a line from 1 s until something gives a floor. Also seen: with a voice
sounding from the start, "No voice" shows for about 100 ms at the 1 s mark (5 of 5 runs), because the screen's own 1 s limit
(`NO_VOICE_S`) ends just before the first run is drawn; then it goes and stays away.

**Open item, not fixed: a wrong octave in the seed.** If the first 50 ms of a phrase is read an octave off, the seed of the first 8 frames takes
the wrong octave, overwrites the correct frames among them and drops the reference kept from the phrase before. This may
be part of the higher onset octave errors above (28.5 % against 19.0 %); that was not checked. A fix changes the scored pipeline, so it needs a
registered round on fresh speakers. That round should also save per-speaker error sums privately, so that a bootstrap over speakers is
possible; this round kept only pooled figures, so A1's narrow margin has no interval.

## Follow-up, 2026-12-22: round 5
The open item above (a wrong octave in the seed) and the cap on real voices were studied in round 5 (`live-pitch-round5-results.md`).
On real read speech the overwriting is very rare (7 of 147,644 start frames), no candidate reduced wrong starts there, and nothing was shipped.
The cap changed no item that starts after a pause and did no harm on speech already under way. The "No voice" flash is fixed.
