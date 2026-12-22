# Pre-registration: live octave reference, breathiness gate floor, and a calmer pitch line (2026-12-22)

Written and committed before any audio of this study was read or scored. One study, three parts, each with its own rule, explore
(where there is a choice) and a confirm run on fresh speakers scored once. Parts A and B fix two known faults of shipped live
behaviour (`live-pitch-smoothing-results-2.md` "Octave handling" and "Known limits"; `live-vq-gate-results.md` "Review 2026-12-21").
Part C applies the owner's decision of 2026-12-22, "Accept missed speech", to round 2's noise gate.

## Shared rules
- **Fresh speakers, asserted.** Part A and C: LibriSpeech train-clean-360 and train-other-500 (CC BY 4.0), M3 dev folds 0-4, not touched
  or disputed, and not named in any JSON file under `bench/` (65+ files: every earlier speaker list, including round 2's
  `bench/livepitch/speakers2.json`, every locked list under `bench/real/`, every result file) or `data/validation/exclusions*.json`.
  `bench/livepitch/pick_speakers3.py` asserts it; eligible 63 F, 74 M; per sex by sha256("20261222:liveoctref:<speaker>"): 6 explore
  (A), 12 confirm (A), 12 confirmC (C) (`bench/livepitch/speakers3.json`). Part B: Common Voice 26.0 English dev speakers as the gate
  study, and further not in the gate study's list (release `cv-livevq-gate`), the phone check's (`cv-livevq-phone`), the dev session
  list (no earlier Common Voice session study) or any 16-hex id in any JSON under `bench/`; `bench/livebreath/floor_pick.py` asserts
  it; per sex by sha256("20261222:livebreath-floor:<speaker>"): 12 explore, 40 confirm; the list goes only to the private release
  `cv-livebreath-floor`. No earlier live study used any of these speakers.
- **Code frozen by hash.** After explore, `bench/livepitch/frozen3.json` (A, then C) records the candidate, the sha256 of the evaluation
  and app code it runs and the `crates/dsp` git tree; `bench/livebreath/frozen.json` (B) records the candidate and the git trees of
  `crates/dsp`, `crates/pipeline`, `crates/align`, `bench/livebreath` and `bench/livevq`. A confirm run refuses to score if any differs.
- **Scored once.** Each confirm workflow refuses when `run_attempt` > 1, when an artifact of an earlier confirm run of that part
  exists, or when `docs/research/live-octave-ref-breath-floor-results.md` records the line `Part A|B|C confirm runs (scored once):`
  (written as soon as a confirm run is read). Part A/C also refuse when the results JSON of that set is committed.
- **Privacy.** Common Voice per-speaker data stays in the private release; only pooled figures are published. No audio leaves a runner.
- Jobs run on GitHub Actions: `livepitch3.yml` (A, C), `live-breath-floor.yml` (B).

## Part A: the octave reference

**Fault.** The octave reference across a pause (kept up to 400 ms, round 2) is the last counted frame. When a voice stops the tracker
often reports a transient last reading 1.5-3 st off (seen: 278-285 Hz at the offset of a 254 Hz syllable); that reading becomes the
reference, and the next syllable, 9-10 st away, is 12 +- 1.5 st from it: flagged as an octave error and drawn dotted (about a quarter of
fake-microphone trials; `app/e2e/live.spec.ts` "speech-like syllables" is flaky under load).

**Candidates.** The octave reference is the **median of the shown pitch of the last N counted frames** (`Settings.octRefN`), N = 3, 5
or 7; everything else as shipped (`holdOct` 8, `octRefS` 0.4, no gate, no smoother). N = 1 is the shipped classifier exactly
(harness parity check). No other values are tried.

**Comparator and checks.** The shipped pipeline (pinned in `eval3.ts`: `CURRENT`). Round 2's checks in their octave-only form, with
check 4 as "not above" (round 2 required "below" because its octave variants aimed at read-speech jumps; this candidate aims at
onsets), and two new checks:
1. added latency <= 80 ms; 2. step and glide lag <= 150 ms; 3. jitter not above shipped; 4. on-screen glitches on clean speech not
above shipped; 5. at 20 dB SNR not above shipped; 6. off-reference episodes <= shipped + 1 a minute; 7. noise false voiced not above
shipped; 8. missed voice at 20 dB <= shipped + 5 points; 9 (explore only). missed voice clean <= shipped + 3 points; 10. octave leap lag
<= 150 ms; **11. onset after a transient: share of test onsets with an octave flag in the first 150 ms below shipped** (the target);
**12. onset octave errors: share of error frames drawn as readings not above shipped** (the round-2 gain is kept).

**New harness conditions** (`bench/livepitch/eval3.ts`, synthetic; new pitches and seeds per set):
- *Onset after a transient*: 12 syllables of 200-300 ms with 100-350 ms pauses, alternating between a base pitch and the base lowered
  by 9, 9.5 or 10 st (drawn per pair), so every next syllable is 9-10 st away: never octave-like (12 +- 1.5) from the true pitch, but
  octave-like from a last reading 1.5-3 st off. Two sources: the e2e fake microphone's voice (8 harmonics at 1/k, gain switched at once,
  48 kHz, phase running through pauses) and round 2's synthetic voice (formants, jitter, breath noise, 16 kHz). 3 items per base pitch
  per source; explore bases 175, 225, 285 Hz; confirm 160, 210, 250, 320 Hz. Also reported: the share of onsets whose previous syllable
  ended with a counted frame more than 1 st off.
- *Onset octave errors*: 6 phrases of 300-400 ms with 100-350 ms pauses; every phrase after the first starts with 50 ms at half or twice
  its pitch (where within 75-600 Hz).
- Everything else as round 2 (steady, step, glide items; DEMAND noise alone, steady and sudden onset; read speech clean and at 30, 20,
  10 dB SNR), with DEMAND **channel 8** (never used) from 200 s into each recording, a new environment split by
  sha256("20261222:liveoctref:<ENV>") (6 explore, the other 11 plus SCAFE confirm), speech mixtures with the noise looped.

**Explore** (once): among N passing all 12 checks, the lowest onset false-octave rate; within 1 point, the smaller N. None passes: no
confirm, A ends. **Confirm** (once, the frozen N, confirm speakers): **ship** (`SETTINGS.octRefN` = N) if it passes checks 1-8 and 10-12.

## Part B: the breathiness speech-gate floor

**Fault.** Live breathiness (B1h 6 s, gate G15, `crates/dsp/src/livebreath.rs`) uses `livevq::speech_frames_floor`, which expires floor
entries on every frame. In a held vowel after a breath within 15 dB of it, the quiet floor expires after 3 s and the breath's level
becomes the floor: the vowel is gated after about 2.7 s (unit test `held_vowel_after_a_loud_breath_is_gated_once_the_quiet_floor_expires`:
269 of 600 vowel frames read), and the app's "Too noisy" figure (vowel level over that floor) drops below 28 dB.

**Candidates** (`livevq::FloorRule::UnvoicedOnly`; digital-silence exclusion and the G15 margin and run kept):
- **G15u**: floor entries are added and expire only on unvoiced frames (the live pitch `Classifier`'s rule), as asked.
- **G15u5**: the same, but only unvoiced runs of at least 5 frames (50 ms) add entries and expire old ones (the `Classifier`'s
  `floorRun`). Added because a synthetic rehearsal (below) showed that with G15u a single tracker dropout inside a held vowel (frequent
  at the joins of a stitched vowel) expires the quiet floor and becomes the floor itself, so G15u gated the vowel as the shipped rule does.

**Criteria.** The gate study's, for B1h 6 s (bench/livevq/gate_score.py functions, calibration -1.36 dB unchanged): clean 1-9, N1-N3 at
30, 20 and 15 dB added noise (N3 coverage >= 0.80), noise alone A1 <= 5 % pooled and A2 <= 10 % worst environment (all six DEMAND
channel-1 environments, as the gate study). Plus the **held-vowel condition**: Common Voice has no sustained vowels, so the vowel is
**stitched from real speech**: the speaker's clean take-B stream's voiced runs (offline pYIN, >= 200 ms, 30 ms trimmed at each end) in
order, joined with 10 ms raised-cosine crossfades, to 8 s. Stream: 1.5 s of the speaker's DEMAND environment at 40 dB under the vowel's
power (it runs under everything), a 0.3 s pink-noise breath 10 dB (primary) or 20 dB (secondary) under the vowel, the vowel, 0.5 s of
room. Measured per rule: the share of the vowel's voiced frames (from 0.5 s) that pass the gate, and, running the app's `LiveBreath`
itself (offline F0 frames released 45 ms behind the audio, updates every 200 ms), the share of updates from 3.5 s into the vowel to
its end in each app state: reading, "Too noisy" (`LiveBreath` voice over noise < 28 dB), none.

**Decision rule** for a candidate (on confirm, the one picked on explore): **(a)** it passes every gate-study criterion that the
shipped G15 passes on the same speakers, and A1-A2; **(b)** its pooled noise-alone share is at most G15's + 0.5 points; **(c)** held
vowel, breath 10 dB under: the app shows a reading in at least 20 points more updates than with G15, and at least 80 % of the vowel's
voiced frames pass. **Explore** picks, among candidates meeting (a)-(c), the most held-vowel updates with a reading; within 2 points
G15u (as specified). None: no confirm, B ends. **Confirm**: ship (`livebreath::GATE`) if (a)-(c) hold. Reported, deciding nothing:
whether the shipped G15 itself passes the gate study's ship rule on these fresh speakers (its pass was fragile: 46 % in a bootstrap).
**"Too noisy" threshold**: if the candidate ships, T = max(28, the confirm median app voice over noise at 20 dB added noise, rounded up)
(the lead's cautious rule; a fresh set does not loosen it). Not changed: the app compares `LiveBreath`'s floor-based figure with T,
while T comes from `checks::check_audio` (an existing mismatch, reported).

## Part C: a calmer pitch line, missed voice accepted (owner, 2026-12-22)

**Rule.** "Accept missed speech": round 2's noise gates are judged on every round-2 check of a gated candidate **except missed voice**
(checks 8 and 9), which is reported plainly (clean and 20 dB, points over shipped) and decides nothing: 1. added latency <= 80 ms; 2.
step and glide lag <= 150 ms; 3. jitter below shipped; 4. on-screen glitches clean below shipped; 5. at 20 dB below shipped; 6.
off-reference episodes <= shipped + 1 a minute; 7. noise false voiced below shipped; 10. octave leap lag <= 150 ms.

**Choice** (owner's rule, on round 2's explore results, `bench/livepitch/results/results2_explore.json`, already reported; no new data):
among round 2's 8 stage-A candidates passing every check above, the lowest on-screen glitch rate at 20 dB SNR; among those within 0.5 a
minute of it, the least missed voice at 20 dB; then the lower glitch rate. All 8 passed those checks on explore; the rule gives
**10 dB over the noise floor, 80 ms runs, 1 s floor (unvoiced runs >= 50 ms), seeded start, running median 3 and One Euro (0.5 Hz,
0.5)** (20 dB glitches 1.4 a minute; the 1 s plain variant, 1.67, has the same missed voice, 32.8 %). It runs with the shipped octave
handling (`holdOct` 8, reference kept 400 ms) and with part A's reference if A ships (`octRefN`), and is compared with the pipeline
shipped at that time. Frozen in `frozen3.json` after part A's decision; **confirm** once on the 24 confirmC speakers with DEMAND
**channel 4** (never used; confirm environments, from 200 s). **Ship** (`SETTINGS`) if checks 1-7 and 10 pass. Shipped with tests,
including an e2e that room noise alone draws no trace.

## Predictions (before any scoring)
| | Expected |
|---|---|
| A, shipped, onset false-octave rate | 3-15 % (rehearsal 7 %; fake-microphone e2e about 25 %) |
| A, candidates | N 3: 1-5 %; N 5 and 7: 0-2 %; onset errors drawn 30-60 % fewer than shipped; read-speech glitches within +-5 % of shipped |
| A, pick / confirm | N 5 (50 %), N 3 (30 %), N 7 (20 %); passes all checks 75 % (most likely failure: check 4 or 5, "not above", by a hair) |
| B, held vowel, app shows a reading (breath 10 dB under) | G15 0-25 %; G15u 0-40 %; G15u5 80-100 %; frames passing: G15 30-60 %, G15u5 >= 90 % |
| B, gate-study criteria | candidates within +-0.05 dB of G15 on every agreement figure; noise alone within +-0.3 points |
| B, pick / confirm | G15u5 (75 %); ship 70 %; shipped G15 passes the gate study's own rule on the fresh confirm set 45 %; T 27-29 dB -> 28-29 |
| C, confirm | noise false voiced 1-6 % (shipped 6-15 %); clean glitches 1-4 a minute (shipped 11-14); jitter 3.2-3.7 cents (shipped 4.5-5.5); missed voice +15 to +25 points clean, +12 to +20 at 20 dB; leap lag 100-140 ms; ships 70 % (most likely failure: leap lag or off-reference episodes) |

**Multiplicity.** A: 3 candidates on explore, one confirm test of 11 checks that must all pass. B: 2 candidates on explore, one confirm
test of 3 conjunctive conditions. C: one candidate (chosen on round 2's explore data), one confirm test of 8 checks. Each ship decision
is conjunctive (more checks make a pass harder, not easier); the three parts change different things and are decided separately. The
held-vowel and onset conditions are synthetic or stitched: they measure the targeted fault, not natural prevalence.

## Rehearsal before registration (synthetic only)
- A: `eval3.ts --selftest full` on frame sequences and on a rehearsal set of synthetic items (seed 5; not the explore or confirm seeds,
  which are new). On it the shipped pipeline flagged 7.1 % of test onsets; median of 3: 2.5 %, of 5 and 7: 0 %; onset errors drawn 21.6 %
  shipped, 11.6 / 8.3 / 7.8 % with N 3 / 5 / 7; the part C gate's octave leap lag 100 ms.
- B: `vocalotl-livevq --floor-study` and `floor_score.py` on two fake speakers made from the synthetic app fixture (TTS reading,
  `app/tests/fixtures/fixture.wav`) with synthetic white and pink noise; no Common Voice or DEMAND audio. Held vowel, breath 10 dB under:
  voiced frames passing G15 70 %, G15u 71 %, G15u5 99.8 %; app reading in 22 % / 22 % / 100 % of updates. This is why G15u5 was added.
  Unit tests: `vocalotl-livevq` `held_vowel_condition_separates_the_floor_rules` (a synthetic vowel without dropouts: G15u reads it to the
  end), `floor_study_runs_b1h_with_both_floor_rules`; `bench/livebreath/test_floor.py`.

## Procedure
1. Commit this file with the code. 2. Dispatch `livepitch3.yml` set `explore` and `live-breath-floor.yml` split `explore`. 3. Freeze
(`frozen3.json` part A; `bench/livebreath/frozen.json`), commit, dispatch each confirm once; record the run line in the results doc
as soon as it is read. 4. After A's decision, freeze part C and dispatch `confirmC` once. 5. Results in
`docs/research/live-octave-ref-breath-floor-results.md` as they come out, predictions next to outcomes. 6. Whatever passes is shipped
with tests that fail on the old code; whatever fails leaves the shipped behaviour as it is.

## Limits
Synthetic onsets and a stitched vowel stand in for real ones; read speech is scored against offline pYIN; noise is mixed digitally;
round 2's limits apply to A and C, the gate study's to B. Part C's choice uses round 2's explore data, already seen when the owner
decided.
