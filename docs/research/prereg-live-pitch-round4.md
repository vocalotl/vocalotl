# Pre-registration: live pitch round 4, a calmer line that is also accurate (2026-12-22)

Written and committed before any audio of this round was read or scored. Results go to `live-pitch-round4-results.md` as they come
out.

## Why
Round 3's part C (`live-octave-ref-breath-floor-results.md`) passed its registered checks: a gate at 10 dB over a 1 s noise floor with
80 ms runs, seeded, then a running median of 3 and One Euro (0.5 Hz, beta 0.5). It was held, not shipped: on clean read speech its rms
error against offline pYIN was 100.8 cents against 31.2 for the shipped line, which the checks did not cover. On synthetic speech the
error is mostly smoothing lag at onsets and pitch moves (median of 3 about 49 % of the squared error, One Euro about 43 %). Without the
median and with One Euro beta 5 the synthetic error was 28.9 cents rms (97 % of frames within 50 cents), 20 ms step lag. This round
tests that proposal on fresh real speech, with accuracy as registered checks, plus round 3's open start-of-session noise burst.

## Pipelines
All run in the app's `Classifier` (`app/src/lib/livepitch.ts`) on frames from the app's `PitchStream`, as in round 3.
- **Comparator, shipped:** the line on main (round 2): no gate, no smoother, `holdOct` 8, octave reference the last frame kept 400 ms
  (`eval4.ts` `SHIPPED`, pinned; equal to round 3's comparator; the harness checks the app default equals it).
- **Candidates** (`eval4.ts` `candidates4()`, in tie order). Every one has part C's gate (10 dB over the noise floor, runs of 80 ms
  whose start is filled in, floor over 1 s moved by unvoiced runs of at least 50 ms, seeded start), round 2's octave handling, and the
  start-of-session fix `floorFirst` (below):
  1. **P5, the proposal:** no running median; One Euro 0.5 Hz, beta 5.
  2. P2: the same with beta 2.
  3. P10: the same with beta 10.
  4. C+: part C's smoothing (median 3; One Euro 0.5 Hz, beta 0.5).
  No other settings are tried (the grid is beta only: the synthetic look found the minimum cutoff hardly matters).
- **Reported only:** part C exactly as scored in round 3 (no `floorFirst`), and P5 without `floorFirst` (what the fix changes).

**Start-of-session fix (`Settings.floorFirst`).** With a level gate, until the first unvoiced run of 50 ms there is no noise floor, and
every frame the tracker called voiced passed: round 3's addendum saw a burst of 12-14 frames of noise drawn at the start of 3 of 120
gated e2e runs. With `floorFirst` nothing is shown before the floor exists. Its cost: a voice already sounding when the microphone opens
is shown only after its first pause (as live breathiness already does, `live-breath.spec.ts` "fails closed"). Unit test
`floorFirst: nothing is shown before the noise floor exists ...` fails without it. In the harness the noise-alone items start at their
first frame, so the fix shows in "noise drawn as voice"; read speech items start with 0.6 s of digital silence.

## Data
- **Speakers, fresh:** `bench/livepitch/pick_speakers4.py` (asserts it): LibriSpeech train-clean-360 and train-other-500 (CC BY 4.0),
  M3 dev folds 0-4, not touched or disputed, not named in any JSON file under `bench/` (77 files: every earlier speaker list, including
  rounds 1-3's `speakers*.json`, every locked list under `bench/real/`, every result file) or `data/validation/exclusions*.json`, and not
  in `bench/real/lists.py`'s locked ids. Eligible 33 F, 44 M; per sex by sha256("20261222:livepitch4:<speaker>"): 6 explore, 12 confirm
  (`bench/livepitch/speakers4.json`). Sessions as rounds 1-3: the first chapter with 4 utterances, joined with 0.6 s silences.
- **Noise:** DEMAND (CC BY 4.0) **channel 12**, never used (rounds 1-3: 1, 16, 8, 4; the aligner's pool: 1), from 200 s into each
  recording; environments by sha256("20261222:livepitch4:<ENV>"): explore OMEETING, NPARK, TMETRO, DLIVING, PSTATION, PRESTO; confirm
  the other 11 and SCAFE. Speech mixtures at 30, 20 and 10 dB SNR, one environment per speaker, as round 3 (`fetch4.py`, `eval4.ts`).
- **Synthetic items** as round 3 (steady vowels, steps, glides, octave leaps; syllable onsets; onset octave errors) with new pitches
  and seeds (explore seed 10, confirm 11; rounds 1-3 used 1-8; the rehearsal 9).

## Measures and checks
Round 3's part C checks, unchanged (`eval3.ts` `checksC`), against the shipped comparator:
1. added latency <= 80 ms; 2. step and glide lag <= 150 ms; 3. jitter below shipped; 4. on-screen jumps on clean speech below shipped;
5. on-screen jumps at 20 dB SNR below shipped; 6. off-reference episodes, clean, <= shipped + 1 a minute; 7. noise drawn as voice below
shipped; 10. octave leap lag <= 150 ms. Missed voice (clean, 30, 20, 10 dB) is reported, not a check (owner, 2026-12-22).

**New, accuracy on clean read speech** (`eval4.ts` `accuracy`), against offline pYIN (`f0Track`) of the same clean audio, over every
frame both offline pYIN and the line call voiced (the line's counted frames), pooled over speakers:
- **A1** rms error (cents) <= shipped + **15** cents;
- **A2** median absolute error <= shipped + **10** cents;
- **A3** share of frames within 50 cents >= shipped - **5** points.

Why these margins: 15 cents is 0.15 st, a tenth of the octave check's 1.5 st tolerance and about a nineteenth of the narrowest preset
band (Androgynous 145-170 Hz, 2.8 st); 10 cents is about 1 Hz at 170 Hz, the readout's step; 5 points of frames beyond 50 cents is a
frame in 20. Part C's cost (+70 cents rms) fails A1 by far. The margins were set from those quantities, not from data of this round.

**Reported, deciding nothing:** the same three with the best alignment within 30 ms per speaker (the line compared with the reference
0, 10, 20 or 30 ms earlier, whichever gives that speaker the lowest rms), and the delays chosen; the three at 20 dB SNR; rms at 30 and
10 dB; onset false-octave flags and onset octave errors drawn (round 3's part A measures); flagged frames a minute.

## Rule
- **Explore** (once, 12 speakers): among candidates passing every check (1-7, 10, A1-A3), the fewest on-screen jumps on clean speech;
  within 0.5 a minute of it, the lowest clean rms error; then the order above (P5 first). None passes: no confirm, **nothing shipped**,
  the round ends.
- **Freeze:** `bench/livepitch/frozen4.json` records the chosen candidate, the sha256 of `eval4.ts`, `eval3.ts`, `eval2.ts`,
  `current_livepitch.ts`, `fetch4.py`, `synth.ts`, `ts-resolve.mjs`, `speakers4.json`, `app/src/lib/livepitch.ts`, `livetrace.ts`,
  `dsp.ts`, and the `crates/dsp` git tree. The confirm run refuses to score if any differs.
- **Confirm** (once, 24 speakers): the frozen candidate decides; the other candidates and the report-only rows are reported on the
  same data and decide nothing. **Ship** (`SETTINGS` = the candidate) if it passes every check (1-7, 10, A1-A3) on confirm; otherwise
  ship nothing (lead's rule).
- **Scored once:** `livepitch4.yml` set `confirm` refuses when `run_attempt` > 1, when an artifact `livepitch4-confirm` exists, when
  `bench/livepitch/results/results4_confirm.json` is committed, or when `docs/research/live-pitch-round4-results.md` holds the line
  `Round 4 confirm run (scored once):` (written as soon as a confirm run is read).

## Also in this round (app tests; synthetic, deciding nothing above)
- **Room-noise e2e** (`app/e2e/live.spec.ts`, ships with a gated winner): white, pink and brown noise at RMS 0.01 from the moment the
  microphone opens; frames 0-900 (the first second **included**, unlike round 3's branch test) drawn in under 0.8 %; a voice over it
  drawn. Run 40 times per kind at 12 workers on the winner's build.
- **`speech-like syllables` flakiness** (`live.spec.ts` "speech-like syllables: each is drawn at once, ..."): 150 runs at 12 workers on
  the shipped build and on the winner's build. If it still fails, find and fix the cause; the test is not loosened.
- **Fresh servers:** every e2e count is on a build made for it, served by a `vite preview` started for that count on a port nothing
  else used; the served `index.html` and main script are checked against the build's own (sha256) before the run, and the server is
  stopped after. (Round 3's gated-build room-noise failures likely came from a reused preview server still serving the old build.)

## Predictions (before any scoring)
| | Expected |
|---|---|
| Shipped, clean | rms 25-40 cents; median abs 4-12 cents; within 50 cents 90-97 %; jumps 10-15 a minute (20 dB: 18-26); noise drawn 8-18 % |
| P5 | rms +5 to +15 over shipped; median abs +2 to +7; within 50 -1 to -4 points; jumps 2-6 a minute clean, 3-8 at 20 dB; noise drawn 1-5 %; jitter 3.6-4.3 cents; added latency 0-20 ms; leap lag 95-120 ms; missed voice +6 to +10 points clean, +8 to +12 at 20 dB |
| P2 / P10 | P2 a little calmer and less accurate (rms +10 to +20); P10 the reverse (rms +3 to +12, jumps 0.5-2 a minute over P5) |
| C+ | fails A1-A3 (rms +50 to +80), passes 1-7 and 10 (95 %) |
| Pick | P5 45 %, P10 30 %, P2 15 %, none passes 10 % |
| Confirm | the pick passes every check 55 % (likeliest failure: A1 by a few cents, or check 4 if a no-median line jumps more than predicted) |
| Fix | the start-of-session burst gone: room-noise e2e 120 of 120 pass with the first second counted; noise drawn as voice falls 0-2 points with `floorFirst` |
| `speech-like syllables` | on fresh servers: 0-3 failures in 150 on shipped; the gate's held 80 ms runs change the onset reference, failures on the winner 0-5 |

**Multiplicity.** Four candidates on explore, one picked; one confirm test of 11 conjunctive checks. More checks make a pass harder.

## Rehearsal before registration (synthetic only)
`eval4.ts --selftest full`: the rehearsal's synthetic items (seed 9) and the app's synthetic test recording (`fixture.wav`, a TTS
voice reading the Rainbow Passage; on it the shipped line equals offline pYIN by construction, so it shows only what a candidate adds):
P5 rms 29.2 cents, median 5.3, 97.1 % within 50, jitter 3.9 (shipped 4.8), step lag 20 ms, leap lag 95; P2 35.7 / 10.2 / 92.9 %;
P10 26.2 / 3.2 / 98.2 %; C+ 83.9 / 36.1 / 61.0 % (best alignment within 30 ms: 46.5). `floorFirst` costs 3 points of missed voice on
the fixture because its cut starts mid-speech, with no pause before the voice. On the fixture alone every candidate would fail A1
(shipped 0 there), which says nothing of real speech, where the shipped line itself errs by about 31 cents.
The room-noise e2e above (first second counted) on a local P5 build with `floorFirst`, fresh preview server, hashes checked: 120 of 120
passed (40 a kind, 12 workers).

## Limits
As round 3: read speech scored against offline pYIN, digital noise mixing, synthetic voices for latency, jitter and leaps. Accuracy is
measured only where the line draws, so a candidate that misses more voice is scored on fewer frames (missed voice is reported next to
it). The e2e counts use a fake microphone in headless Chromium.

## Amendment, 2026-12-22 (after the confirm run and the ship): the wait for the noise floor is capped at 1 s
Everything above is as registered and is not edited. This section was written and committed before the change was coded or run.

**Why.** An independent review found that `floorFirst` has no time limit: until the first unvoiced run of 50 ms every frame is
rejected. A vowel, hum or sung phrase already sounding when the microphone opens is never drawn while it lasts (0 of 2996 frames over
30 s) and the screen says "No voice". Steady mains hum does the same to speech over it: the tracker calls the hum voiced, no unvoiced
run comes, and no syllable was drawn in 30 s. The cost stated above ("shown only after its first pause") did not say that the pause
may never come.

**What changes, exactly.** One setting, `Settings.floorWaitS` = 1 s (`SETTINGS`). While there is no noise floor, frames 0-99 are
rejected as now; from frame 100 (1.00 s after the first frame) a frame the tracker calls voiced passes the level test until a floor
forms. There is no fallback value for the floor. Once a floor exists the gate is as registered. Nothing else changes: the 80 ms runs,
the seeded start, the smoother and the octave handling are P10's. Lead's decision: a steady hum drawn as a line, until the first pause
gives a floor, is accepted as the smaller fault.

**Not scored on real voices.** P10 with the cap has not been scored on real voices, and the confirm run is not repeated. The inference that
it does no harm comes from P5 with and without `floorFirst` in the round 4 artifacts: explore, noise drawn as voice 6.6 % and 6.7 %, jumps
at 20 dB SNR 2.43 and 2.53 a minute, the rest equal; confirm, equal to the first decimal. The cap lies between the two (before 1 s it
is `floorFirst`, after it the version without). It is an inference from another beta, on items where a floor forms early (speech
items start with 0.6 s of silence), so it says little about voices that sound from the first frame; those are covered by the
synthetic criteria only.

**Pass criteria (synthetic, fixed now).** Items at 48 kHz in 128-sample blocks through the app's `PitchStream` with the shipped settings, one run
each; `synth.ts` `voice()` (-20 dBFS, cycle jitter, shimmer, breath noise 20 dB down), sounding from the first sample. "Counted" is
state `ok` (the solid line).
- **K1 held and sung voice:** vowels held at 120, 200 and 220 Hz, and a legato phrase (200, 225, 250, 225, 200, 180 Hz, 0.8 s a
  note, repeated, 80 ms glides, vibrato 5.5 Hz of +/-50 cents, no pause), each of 5, 10 and 30 s (12 items). Every item: the first
  drawn frame is 100-115; at least 95 % of the frames from 1.10 s to the end are counted; at least 95 % of the counted frames are
  within 100 cents of the intended pitch.
- **K2 speech over hum:** hum of 100, 120 and 180 Hz (harmonics 1-5 at 1/k) at -60, -50 and -40 dBFS RMS with white noise 20 dB under it,
  from the first sample to the end (30 s); over it, from 0.5 s, syllables of 250 ms with 120 ms between them at 190, 254, 150, 220,
  170, 240, 160, 230 Hz in turn (9 items). A syllable is drawn when at least half of its frames are counted and within 100 cents of
  its pitch. Every item: at least 90 % of the syllables that start after 1.1 s are drawn.
- **K3 noise alone:** white, pink and brown noise at RMS 0.01 in the room-noise e2e (frames 0-900): under 0.8 % drawn in every
  one of 40 runs per kind, on a fresh preview server with the served build checked. The Node test (27 noise items) still draws nothing.
- **K4 speech that starts after a pause:** frame for frame the same as without the cap (every field of every frame, and every revised
  frame): the app's synthetic recordings `fixture.wav` and `mic.wav` whole, and the K2 syllables without hum after 0.5 s of room noise at -60 dBFS.
If one fails, the change is not tuned: work stops and the failure is reported. Results go to `live-pitch-round4-results.md`.
