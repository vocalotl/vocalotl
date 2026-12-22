# Results: live resonance on people's own devices and in free speech (2026-12-22)

Scored once per arm on confirm, as pre-registered in `prereg-live-vowels-phone-free.md` (registration 7295175, merged in 1126f94; code frozen after explore in 50617e3, `bench/livevowel/pf_frozen.json`; labeller sha256 58aef56d…0192 as `frozen.json`, checked by the guard).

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

Speakers with at least one reading: phone `APP` 57 of 60, free 56 of 56. Bias 95 % intervals: phone −0.017, −0.002; free −0.018, −0.000. Secondary, SD of (mean live − saved take A): phone 0.035, free 0.043.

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
