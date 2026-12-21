# Pre-registration: how much each recording problem moves the app's measures (2026-12-21)

Registered and committed before any confirm take was built or measured. Code: `bench/recfx/` (speakers `speakers.py` → `speakers.json`, takes `takes.py`, problems `degrade.py`, scoring `score.py`, synthetic test `test_score.py`), workflow `.github/workflows/recording-problems.yml` (`set=confirm` measures and scores in one dispatch). Results go to `docs/research/recording-problems-results.md`.

## Why
`docs/design/bad-recordings.md` (commit a9280bd, under owner review) sorts every recording check into **fatal** (not saved), **caveat** (saved, no change claim) or **note**. Most audio rules are marked "Provisional: no evidence measures the effect on our numbers": too quiet, clipping, sound cut off in pauses (gate), noise-reduction fade, browser processing left on, Voice Isolation, no noise floor, band limit, automatic gain, fewer than 20 vowels, and SNR 10–20 dB. The plan asks for "thresholds derived from how much each problem shifts the measures". This study measures that shift on dev readings, against the app's own change thresholds. It does not change `bad-recordings.md` or any app code; the results document lists where the evidence agrees or disagrees with it, for the owner.

## Data (dev only; no locked set is read)
- **VCTK 0.92** (CC BY 4.0), mic1, the app's text: Rainbow sentences 006-011 (as the passage-shift and same-day studies). Speakers: the live-tracking split of the VCTK dev speakers (`bench/livetrack/speakers.json`, which already removed the 40 speakers of the locked lists `bench/real/test_list.json` and `test_list_v2.json`), reused unchanged: **16 explore, 50 confirm**. Audio from the Hugging Face parquet copy (`bench/livetrack/fetch_vctk.py`, 16 kHz).
- **LibriSpeech dev-clean and dev-other** (CC BY 4.0): speakers in a dev fold (0-4) of `data/splits/m3_speakers.json`, not named under any locked key in `bench/real/` (`test_list.json` libri_dev_clean, `test_list_v2.json` libri_test_other, `m3b_test_list_v3.json` libri; all VCTK keys likewise): 36 speakers; per sex ordered by sha256("20261221:recfx:<speaker>"), first 4 per sex **explore (8)**, the rest **confirm (28)**. These speakers were used before only as dev material (M3b dev, same-day study corpus B); no recording-problem shift was ever computed on them.
- **Clean take.** VCTK: the sentences that exist, each followed by 0.5 s of room tone and with 0.5 s before (white noise at −65 dBFS rms, seeded; the corpus is silence-trimmed, so it has no pauses; −65 dBFS is the pipeline's synthetic room tone of the hum experiment). LibriSpeech: the chapter with the most audio, utterances in reading order until at least 34 s (take a of `bench/vq_sameday/libri_halves.py`), joined end to end (their own floor and pauses).
- All processing at 16 kHz, the analysis rate (the pipeline resamples every input to 16 kHz, so nothing above 8 kHz reaches a measure).

## Measurement (the app's own native code)
`crates/pipeline` `vocalotl-cues --scale-method 2 --f0-track` at the registration commit (the aligner and `crates/dsp`, as the app's WebAssembly; method 2 = fuse; 100 bootstrap draws, seed 1, as `analysisRequest`). One utterance line per take (the whole take, the whole text). `--f0-track` (new, off by default) only adds the gated F0 track to the output.

Measures and usability (the app's rules):
- Pitch median `f0g_median_st_re100`, pitch upper `f0g_p90_st_re100`, pitch variability `f0g_sd_st` (st); usable with at least 200 uncensored frames (2 s).
- Resonance 100·ln `scale` (%, the log scale `change.ts` uses); usable when the fuse criterion ran (`criterion == fuse`, tokens > 0; otherwise the app reports no-vowels).
- Weight `dsp.weight.h1h2_star_db`: finite, `n_frames_corrected` ≥ 150, pitch usable. Breathiness `cpps_praat_vowels_db`: finite, `cpps_praat_vowels_frames` ≥ 1000.
- Shown uncertainty: pitch median range = the app's moving-block bootstrap of the gated track (`bootstrap.ts`, ported line for line and checked equal on a real track); resonance range = `scale_ci95`. Weight and breathiness show no per-take range.

## Problems and severities (`degrade.py`; every random draw seeded by condition and take)
| Problem (check) | Simulation | Severities | Reference |
|---|---|---|---|
| Control | pink noise, inaudible | 45 dB SNR | clean |
| Noise (SNR) | white and pink noise; SNR = power of active speech frames (20 ms frames within 30 dB of the 95th percentile) over noise power | 30, 25, 20, 15, 12, 10, 5 dB | clean |
| Too quiet (`level`) | speech scaled so the 95th percentile of 20 ms RMS = target, over a fixed device floor (white, −91 dBFS rms: a 65 dB-SNR MEMS microphone at −26 dBFS sensitivity), 16-bit quantised | −45, −55, −60, −65, −70 dBFS | clean |
| Clipping (`clipping`) | scaled so the given share of samples exceeds full scale, hard-clipped at ±1 | 0.01, 0.05, 0.2, 1, 3 % | clean |
| Noise base | pink noise 30 dB (the floor the next four act on; same draw as their input) | | clean |
| Sound cut off (`gate`) | noise gate on base: digital zero when the 10 ms level is more than X dB below the 95th-percentile frame; 50 ms hold, 20 ms close | X = 30, 25, 20, 15 | base |
| Noise-reduction fade (`nr-hangover`) | on base: full gain while the 10 ms level is within 25 dB of the 95th percentile, else the gain sinks towards −D dB (300 ms time constant; back up in 5 ms) | D = 6, 12, 20, 30 dB | base |
| Automatic gain (`agc-release`) | on base: gain = 95th-percentile level minus a peak-hold envelope (10 ms attack, 1.5 s release), capped at +G dB, so the floor climbs in pauses | G = 3, 6, 12, 20 dB | base |
| Browser processing (`settings-ignored`) | on base: WebRTC audio processing (`webrtc-noise-gain` 1.3.0: an older WebRTC library than browsers ship, a **stand-in**; it always high-passes): high-pass only; noise suppression 1-4; AGC (target −3 dBFS); NS 2 + AGC (the browser default combination) | 8 settings | base |
| Voice Isolation (`voice-isolation`) | **stand-in**: DeepFilterNet3 (open neural suppressor, `deep-filter` 0.5.6 CLI, sha256 pinned; run at 48 kHz, delay-compensated). Apple's Voice Isolation model is not available, so this measures what a strong neural suppressor does, not Voice Isolation itself | attenuation limit 12, 24, 100 dB; 100 dB + post-filter (on base); 100 dB on a pink 15 dB input (against clean) | base / clean |
| Band limit (`bandlimit`) | 8th-order Butterworth low-pass; phone: plus a 4th-order 300 Hz high-pass | 7, 5.5, 4, 3.4 kHz; 300-3400 Hz | clean |
| No noise floor (no SNR) | VCTK only: the sentences abutted, no pauses | 1 | clean |
| Fewer than 20 vowels (`few-vowels`) | the first ⌈k·n/6⌉ of the take's n sentences or utterances (k = 1-4), whole units, their text only | 4 | the full clean take |

## Statistic
- Per take, condition and measure: **shift s = value(condition) − value(reference)**, when both are usable. "Lost" = usable on the reference, not after (the app then shows no number; counted, not a shift).
- Per condition and measure: n, lost, median s, and **P95 = the 95th percentile of |s|** over takes (both corpora pooled), with a take (= speaker) bootstrap 95% interval (2,000 draws, seed 20261221); P95 per corpus is reported too.
- Two pooled analyses read what the checks read: **measured SNR bins** (the pipeline's `snr_db`, the aligner-silence power ratio the app's SNR check uses; all noise conditions; bins ≥ 20, 15-20, 10-15, < 10 dB) and **vowel-token bins** (fuse tokens used; the truncated takes; < 20, 20-39, 40-59, ≥ 60).
- Uncertainty (report only): for pitch median and resonance, median of |s| / half-width of the reference take's shown range, and the share of shifted values outside that range.

## Rule (written in `score.py` at commit 132b5c8, before the explore run)
Thresholds **T** = the app's change thresholds at registration: pitch **3.8 st** (`SDC_F0_REL`), resonance **7.6 %** (`SDC_SCALE_REL`; 7.33 on the 100·ln scale), weight **5.0 dB** and breathiness **2.6 dB** (`VQ_BAND_DB`, set today by `vq-multiday-results.md`; the request named the earlier 10.9 and 2.74 dB, which the results also report as a secondary reading). Pitch upper has no threshold in the app; the pitch 3.8 st is used as its yardstick. Pitch variability has no threshold: reported, not categorised.

Per condition and measure: **fatal** if P95 > T (the shift can exceed the change threshold); **caveat** if P95 > T/2; **note** otherwise. The category from the interval's upper end is reported as a sensitivity reading; the point estimate decides.

**Evidence category of a check** = the per-measure categories at the **mildest simulated severity the check flags** (what the mildest flagged take shows); the **escalation point** = the mildest severity at which a measure becomes fatal (a suggested second limit). Mapping:

| Check (bad-recordings.md outcome) | Mildest flagged condition | Why |
|---|---|---|
| Too quiet, < −60 dBFS (fatal) | −65 dBFS | first level below −60 |
| Clipping, > 0.05 % (caveat all) | 0.2 % | first share above 0.05 % |
| Sound cut off (caveat all) | gate X = 25 | first gate whose pauses reach digital zero in both corpora (explore: floor −37 to −84 dB; X = 30 only −2 dB) |
| Noise-reduction fade, floor falls > 12 dB (caveat all) | D = 30 | first depth whose pause floor (10th-percentile frame) falls ≥ 12 dB in both corpora (explore: −12.0 and −17.5 dB) |
| Automatic gain, floor rises > 3 dB (caveat weight, breathiness; note pitch, resonance) | G = 6 | first cap whose floor rises > 3 dB in both corpora (explore: +4.3 and +5.5 dB; G = 3 +2.5 to +2.8) |
| Browser processing left on (caveat all) | WebRTC NS 2 + AGC | the browser default |
| Voice Isolation (fatal) | DeepFilterNet3, 100 dB | full suppression (stand-in) |
| Band limit < 8 kHz (caveat resonance, weight, breathiness; pitch counts) | 7 kHz | first edge below 8 kHz |
| No SNR (caveat all) | no pauses; plus the SNR bins (the noise it hides is unknown) | |
| Vowels used < 20 (caveat resonance) | token bin < 20 | |
| SNR 15-20 dB (note) | measured bin 15-20 | |
| SNR < 15 dB (fatal) | measured bin 10-15 | |

A check **agrees** with `bad-recordings.md` for a measure when the evidence category equals the document's outcome for that measure (its "caveat, X only" means note for the other measures). Disagreements are listed both ways (evidence milder, evidence stricter). The control row says how far the measures move for any change of the samples; it is reported next to every table and does not change the rule.

## Explore (done before this registration; explore speakers only)
Run 50752970223 (commit 56d3c43; 22 of 24 explore takes: two VCTK speakers were lost to a Hugging Face 429, since fixed with staggered retries and a take count that fails the job). Seen there: breathiness was the most sensitive measure (fatal from about 20 dB SNR and at −60 dBFS); resonance fatal below about 15 dB measured SNR, at −65 dBFS, and at 4 kHz and lower band edges; pitch median moved little except for the 300-3400 Hz phone band; WebRTC processing moved weight by about 4 dB (caveat); the gate, fade and automatic gain models stayed note; DeepFilterNet3 was caveat for breathiness; with fewer than 20 vowels, weight and breathiness were mostly not measurable. Changes after explore (none to the rule or statistic): the severity mapping above was read off the explore calibration (floor changes, zero frames), and two conditions were added without explore data (noise at 25 dB; WebRTC high-pass only, to see whether the WebRTC weight shift is the high-pass).

## Predictions (informed by explore)
- Clean takes usable: pitch and resonance all; breathiness about 85 %; weight about 40 % (VCTK readings are short for 150 corrected frames). Vowel tokens used under 20 in 15-30 % of clean takes.
- Fatal: breathiness at measured SNR 15-20 and 10-15; resonance at 10-15; breathiness and resonance at −65 dBFS; resonance at 4 kHz, 3.4 kHz and 300-3400 Hz; pitch upper and weight at 300-3400 Hz.
- Caveat: weight under WebRTC processing (also with the high-pass only); breathiness under DeepFilterNet3.
- Note: clipping up to 1 %; gate, fade, automatic gain at every severity; 7 kHz band; no pauses; pitch median everywhere except the phone band.
- Control: every measure note.
Missed predictions are reported as missed.

## Threats
- Simulations, not devices: the gate, fade and AGC are simple models; WebRTC and DeepFilterNet3 are stand-ins (named above). Real phone pipelines combine several of them.
- Studio (VCTK, synthetic pauses) and home audiobook (LibriSpeech) readers, not phones; 34-45 s takes.
- P95 from 78 takes is about the 4th-largest shift; the interval is wide; the point estimate decides.
- The resonance measure moves even under the control (fuse can switch ceilings); the control row shows the size.
- Truncated takes share their audio with the full take, which understates the shift of a short reading.

## Amendment 1 (2026-12-21, before any confirm measure was scored)
The first confirm dispatch (run 50754907126, at the registration commit f4c06aa) stopped in the take step of two shards: VCTK p315 has no audio in the corpus, and p292 has no Rainbow sentence (002-012) in the parquet copy, so neither has a take, and the take check required one for every listed speaker. The run was cancelled; no score was computed (the score job needs every shard). Change: a VCTK speaker whose sentences 006-011 are all absent after a completed fetch is dropped and counted (the workflow prints it); any other missing take still fails the run. Confirm: 48 VCTK + 28 LibriSpeech speakers. Nothing else changes. The confirm is then dispatched once from the amended commit.

## Reported
`docs/research/recording-problems-results.md`: the tables of `score.py`, the per-check evidence categories, agreement with `bad-recordings.md`, predictions next to outcomes, run id and output hashes. Scored once.
