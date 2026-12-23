# Results: live resonance on people's own devices and in free speech (2026-12-22)

Scored once per arm on confirm, as pre-registered in `prereg-live-vowels-phone-free.md` (registration 7295175, merged in 1126f94; code frozen after explore in 50617e3, `bench/livevowel/pf_frozen.json`; labeller sha256 58aef56d…0192 as `frozen.json`, checked by the guard).

Counts of Common Voice speakers are rounded down to tens ("under 10" below that), so that no small group can be worked out.

phone arm confirm run (scored once): 50954877389

free arm confirm run (scored once): 50954880774

| | Run | Speakers with takes | Score output (sha256) |
|---|---|---|---|
| Phone explore (Common Voice) | 50952228996 | 20 (10 F, 10 M) | `live-reso-gate-score-explore-phone` |
| Free explore (EdAcc) | 50952232643 | 20 (10 F, 10 M) | `live-reso-gate-score-explore-free` |
| Phone confirm | 50954877389 | 60 (30 F, 30 M); 5 dataset files, set hash e87055ac… | a39afc88… |
| Free confirm | 50954880774 | 56 (28 F, 28 M; 4 of 60 had fewer than 12 pseudo-utterances) | c23d2c95… |

Common Voice per-speaker readings stay in the private release `cv-livereso-gate`; figures here are pooled. Phone pick (plan job of the explore run, counts only): eligible pool F 513, M 1,889 after leaving out 288 speakers of the earlier live studies.

## Decision: **fail in both arms**. Live resonance is not shown.

The decisional row (`APP`: the app's own pitch path, labeller and `LiveReso`, 10 s window) fails the limits of agreement and coverage on phones, and limits, repeatability and coverage in free speech. Bias, sex difference, correlation, warp, F0 robustness and cost pass in both arms.

## Confirm (ln units; limits bound ±0.073 = 7.6 %)

| # | Criterion | Phone `APP` | Free `APP` | Phone `OR` (oracle labels) | Free `OR` |
|---|---|---|---|---|---|
| 1 | bias (≤ 0.02) | −0.010 ✓ | −0.008 ✓ | −0.010 | −0.010 |
| 2 | sex difference (≤ 0.03) | −0.013 ✓ | −0.010 ✓ | −0.003 | −0.010 |
| 3 | within-sex r (≥ 0.80) | 0.89 ✓ | 0.87 ✓ | 0.82 | 0.87 |
| 4 | limits of agreement | **−0.100, +0.081** ✗ | **−0.117, +0.101** ✗ | −0.106, +0.085 ✗ | −0.125, +0.105 ✗ |
| 5 | repeat SD (≤ 0.03) | 0.029 ✓ | **0.033** ✗ | 0.029 | 0.036 ✗ |
| 6 | coverage (≥ 0.90) | **0.64** ✗ | **0.69** ✗ | 0.95 | 0.98 |
| 7 | warp slope (≥ fuse − 0.10) | 0.83 (fuse 0.90) ✓ | 0.81 (fuse 0.89) ✓ | 0.84 | 0.83 |
| 8 | F0 ×0.7 / ×1.4 vs fuse | +0.005 / +0.003 ✓ | −0.005 / +0.001 ✓ | ✓ | ✓ |
| 9 | update p95 native / latency | 1.6 ms / 251 ms ✓ | 2.2 ms / 253 ms ✓ | — | — |

Speakers with at least one reading: phone `APP` 50 of 60, free 56 of 56. Bias 95 % intervals: phone −0.017, −0.002; free −0.018, −0.000. Secondary, SD of (mean live − saved take A): phone 0.035, free 0.043.

`LV_0.5` (the stage-B research path, F0 over the whole stream) is within 0.004 of `APP` on every criterion (phone limits −0.104 / +0.080, coverage 0.62; free −0.114 / +0.102, 0.63): **the app's sliding-window pitch is not the problem**. The oracle labels (`OR`) fix coverage (0.95, 0.98) but not the limits: a 10 s window of short browser clips or of conversation does not pin the saved-take scale to ±7.6 % even with perfect vowel labels. On LibriSpeech read speech the same estimator was −0.066 / +0.054.

Explore (looked at, nothing set) showed the same pattern: phone `APP` −0.095 / +0.069, coverage 0.72, repeat 0.032; free −0.088 / +0.093, coverage 0.66, warp 0.78; `OR` passed all nine on phone explore and failed limits and repeatability on free explore. No code bug was found.

## Update cost in the browser (review M2)

`vl_reso_push` at 4× CPU throttle on a worst-case stream (every frame a vowel, a new chunk every 150 ms; `bench/livevowel/reso_cost_x4.json`): p95 22.0–31.9 ms, mean 13.0–16.0 ms, worst 35–72 ms per 100 ms push; latency 150 + 92.5 + 31.9 + 4.0 = 278 ms, inside the 300 ms budget, so the update was not rewritten. Natively p95 4.3–5.4 ms (re-deriving the chunks over the 15 s buffer is about 16 % of it).

## Predictions against outcomes

| | Predicted | Outcome |
|---|---|---|
| Phone `APP` | bias ±0.015; r 0.80–0.92; limits ±6–9 %; repeat 0.02–0.035; coverage 0.85–0.97; warp 0.80–0.92; pass 45 % | −0.010; 0.89; −10.0 / +8.1 % (wider); 0.029; 0.64 (lower); 0.83; fail |
| Free `APP` | r 0.70–0.88; limits ±7–11 %; bias ±0.03; pass 30 % | 0.87; −11.7 / +10.1 % (at the wide end); −0.008; fail (also coverage, repeat) |
| `APP` against `LV_0.5` | mean readings within 0.005 | within 0.004 ✓ |
| Cost | native p95 3–8 ms; latency 260–280 ms | 1.6–2.2 ms; 251–253 ms (by the registered formula) |
| Gate | pass 20 %, phone only 25 %, fail 55 % | fail |

## What changed in the app code (no UI)

- `app/src/lib/livevowel.test.ts` drives `LiveResonance` from the frames of the app's `PitchStream` (sliding-window pYIN), as the live worker does (M1); the reading on the fixture stays within 7.6 % of the saved take.
- `labelsOf` takes the arg-max of the eleven group posteriors and labels it when it is a vowel at θ or above (test: "labels the arg-max vowel, not the first one over the threshold", which failed before the change).
- The shipped `livevowel.bin` is causal with 8 frames of look-ahead (Rust test `shipped_model_is_causal_with_eight_frames_of_look_ahead`; TypeScript test "ships a causal labeller with 8 frames of look-ahead").

## Limits

- Same audio for live and reference; per-speaker spread of the window, not take-to-take change.
- Common Voice: 6 + about 14 short clips per speaker, so take B is about a minute of speech and the 10 s window often holds too few labelled vowels. EdAcc: conversation with backchannels and overlap, many second-language speakers, Zoom coding.
- One registered window (10 s) and threshold (0.5) from stage B; longer windows were not tested here.

## Review, 2026-12-22 (after scoring)

Corrections to the wording above. The outcome stands: both arms fail, live resonance is not shown. Nothing was re-scored; criteria, figures and the pre-registration are unchanged.

### Latency margin

- The registered "3 × native p95" understates the browser factor. On the same worst-case stream the update took p95 22.0–31.9 ms at 4× throttle (`bench/livevowel/reso_cost_x4.json`) against 4.3–5.4 ms natively: about 4–7.4×. Criterion 9 passes as registered; the 251 and 253 ms in the table are not browser latencies.
- The 278 ms is one host's 4× throttle. It leaves out the update cadence (one reading per 100 ms push) and the load of a shared worker (pitch tracker, labeller and update together).
- A rerun in review on a loaded box gave 299–329 ms (not committed).
- The 22 ms margin under the 300 ms budget is therefore not robust. **Latency must be measured again, on target devices, before this update is reused.**

### "The window, not the labels"

- **Free speech: holds.** The review found this robust.
- **Phones: weak.** It rests on a few outlier speakers. In the review's leave-out check of the phone `OR` limits (−0.106, +0.085), dropping under 10 speakers brings them to the ±0.073 bound. This is a post-hoc look and changes no decision. On phones the results do not show whether the window or the labels limit the agreement.

### `LV_0.5` against `APP`

"Within 0.004 on every criterion" is true only for the bias and the limits of agreement. Confirm, `APP` → `LV_0.5`:

| | Phone | Free |
|---|---|---|
| coverage | 0.64 → 0.62 | 0.69 → 0.63 |
| within-sex r | 0.89 → 0.88 | 0.87 → 0.88 |
| warp slope | 0.83 → 0.84 | 0.81 → 0.81 |
| repeat SD | 0.029 → 0.028 | 0.033 → 0.034 |

Both rows fail the same criteria in each arm, so the conclusion about the app's pitch path is unchanged.

### What "no code bug was found" in explore covers

The pre-registered step: look at the pooled explore table of each arm (speaker counts, the nine criteria, `APP` beside `LV_0.5` and `OR`). Nothing in those tables led to a code change. No further check (per-speaker readings, audio, labels or a code audit) is recorded, so it is not a verification of the code. The equality of the Rust and TypeScript F0 frames, checked before registration, is now a committed test (`app/src/lib/livevowel.test.ts` and `app_f0_matches_the_typescript_pitch_stream_on_the_fixture`, both against `app/tests/fixtures/fixture_app_f0.f32`; 4,404 frames).

### Attribution

Free-speech arm: the Edinburgh International Accents of English Corpus (EdAcc), Sanabria et al. (2023), ICASSP, arXiv:2303.18110, CC BY-SA 4.0, Hugging Face `edinburghcstr/edacc`. The runs read `main`, last modified 2024-02-22 at commit `d9ae7bd344f0562b766ec93ee5ce8f2f9568ce66`, which `pf_prep.py` now pins.

### Per-speaker readings and code since the runs

- The free-arm runs uploaded their per-speaker readings (EdAcc speaker ids) as public Actions artifacts, `live-reso-gate-free-{explore,confirm}-{0..3}`, which expire on 2027-01-21. `live-reso-gate.yml` now keeps them in the private release, as for Common Voice. The score artifacts hold pooled figures only.
- The confirm runs used the code frozen in `pf_frozen.json` (kept as that record). `pf_prep.py`, `livevowel.rs` (a test only) and the workflow have changed since.
