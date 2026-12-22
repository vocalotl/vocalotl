# Pre-registration: live resonance with a labeller trained on phone-quality audio, and longer windows (2026-12-22)

Written and committed before any training, and before any audio of this study was read or scored. Follows `live-vowels-phone-free-results.md` (live resonance failed on people's own devices and in free speech; its review section). The owner approved retraining (2026-12-22). No UI in this work; live resonance stays hidden whatever the result, and the lead decides after an independent review.

## Questions

1. Does a labeller of the same size and look-ahead, trained also on people's own devices, bring live resonance inside the original nine criteria on phones?
2. Does a longer window (20 or 30 s) do it, on phones and in free speech?
3. Does clean read speech still pass with that labeller and window?

## Licence check of the training audio (primary pages read 2026-12-22)

Test: may the trained weights be shipped publicly with the app?

| Source | Terms | Used for training |
|---|---|---|
| LibriSpeech train-clean-100 with our MFA labels, RIRS_NOISES, codecs | as for the shipped labeller (`crates/align/DATA_LICENCES.md`): CC BY 4.0, Apache 2.0 | yes |
| Common Voice Scripted Speech 26.0, nine English subsets (Mozilla Data Collective) | Each of the nine dataset pages: licence CC0-1.0; "You agree not to attempt to determine the identity of speakers", "You agree not to rehost this dataset"; the Southern American subset also bars creating or publishing "voice-cloning systems". The Collective's terms (last updated 2026-10-28) bar derivative works and other uses "except as expressly permitted in the Data Consumer License"; CC0 permits them. Nothing in either text limits models trained on the data or their release. | **yes**: a 0.5 MB phone classifier is neither the dataset nor a voice-cloning system, holds no audio, id or per-speaker value, and cannot identify a speaker. Same reading as for the shipped perception model (`m3_model.json`, fit partly on Common Voice). Appendix 1 of the terms asks that "model outputs" be disclosed as machine-generated: for a screen, a line that readings are computed estimates. |
| MFA 3.4.5 and english_us_arpa v3.0.0 (labels of the Common Voice clips) | MIT; CC BY 4.0 | yes, as for LibriSpeech |
| EdAcc | CC BY-SA 4.0: whether share-alike reaches weights is not settled | **no** (evaluation only) |
| EARS, Speech Accent Archive | non-commercial, and locked | no |
| DEMAND | CC BY 4.0, but it is the test noise of stage A | no |

This is our reading, not legal advice.

## Labeller

`crates/align/train/train_live.py --cv`, workflow `live-vowel2-train.yml`. Network, front end, causal normalisation, look-ahead (8 frames, 92.5 ms), width 160, int8 size (about 0.50 MB) and so CPU cost are those of the shipped labeller; trained from scratch, seed 0, 240 minutes on a CPU runner, **one run, no selection between models**. θ = 0.5 stays.

- Half of the examples: LibriSpeech, exactly as the shipped labeller (its augmentation: EQ and band limits, rooms, noise, gain, clipping, speed, codecs; the 40 stage-A speakers held out).
- Half: Common Voice clips of one speaker, 0.1–0.6 s of silence between them, women and men equally often; half of these through the same augmentation, half with a gain change only (real devices as they are); speed 0.85–1.2 with probability 0.3.
- Common Voice speakers (`bench/livevowel/rt_pick.py`; private list, picked once): dev folds 0–3, labelled F or M, not touched, disputed, excluded or dropped, in no JSON under `bench/`, not in the locked session list, **in no earlier live study** (`cv-livevq-phone`, `cv-livevq-gate`, `cv-livebreath-floor`, `cv-livereso-gate`; 368 speakers), largest session of 8 to 39 clips; up to 700 per sex, up to 16 clips each; another 20 per sex (split `check`) are never trained on. Labels: Montreal Forced Aligner, one speaker per folder; clips with an unknown word or no alignment are dropped.

**Label checks, before any reading is computed** (θ = 0.5): stage A's quantities on the stage-A *explore* speakers (its confirm speakers were scored once and stay closed) and on the 40 `check` speakers, new against shipped model. **Go on only if** kept precision is ≥ 0.70 clean and ≥ 0.60 phone, false vowels in pauses ≤ 0.02 in noise and phone (stage A's gate), and right-vowel recall on the `check` speakers is higher than the shipped model's. Otherwise the study stops there and says so.

## Estimator and windows

The app's path as in the last study (`PitchStream` F0, labels in 100 ms blocks, `LiveReso`), at **W = 10, 20 and 30 s** (`LiveReso::with_window`). Nothing else changes. Rows: `APP` (retrained labeller, decisional), `OLD` (shipped labeller), `APPOR` (oracle labels from forced alignment, released with the labeller's delay). One calibration constant per row and window: the median over the explore speakers of the three arms of (mean live reading − saved-take fuse), frozen for confirm.

A reading may appear before the window has filled, as in the app, and counts, as before. The limits over only the updates that criterion 6 counts as eligible are printed beside it (`settled`; decides nothing).

## Data

Takes are longer than before, because three readings that share no audio (criterion 5) need more than 60 s after the first at W = 30: take B holds units until 130 s of audio; a speaker with under 120 s is left out and counted. Reference: the saved-take fuse of take B. WORLD copies as before, of the first 12 clips, 7 pseudo-utterances or 5 utterances of B (about a minute).

| Arm | Explore | Confirm |
|---|---|---|
| **Phone**: Common Voice, a session of at least 40 clips; the same pool rules, and not in the dev session list | 10 F + 10 M | 30 F + 30 M |
| **Clean**: LibriSpeech train-clean-360, M3 dev folds, not locked, in no live study (`rt_clean_pick.py` → `clean_speakers2.json`; most of them are in the multi-day voice-quality list, which is not a live study) | 10 F + 10 M | 30 F + 30 M |
| **Free**: EdAcc | the 20 explore speakers of the last study again (looked at there, nothing was set on them) | **none, see below** |

No confirm speaker is used in training, in explore or in an earlier live study.

**Free speech has no confirm set here.** EdAcc has 121 labelled speakers; the last study used 80, so 41 (22 F, 19 M) are unused: too few for the registered 30 + 30, and some will not have 130 s. Its earlier confirm speakers are not reused. Options for the lead, only needed if the free arm passes explore:
- **(a), proposed:** the AMI Meeting Corpus, individual headset microphones: CC BY 4.0, 189 participants (66 F, 123 M in `participants.xml`), conversational, transcribed, never used by this project, so 30 + 30 is possible. The site asks for a free registration, though the files are openly linked; the owner should say whether that is acceptable. Headsets are not phones, and many speakers are not native.
- (b): the 41 unused EdAcc speakers as a smaller confirm set.

## Criteria (each arm, each window; ln units, 0.0733 = 7.6 %)

The original nine and their bounds, unchanged (`prereg-live-vowels.md`; code `bench/live/score.py`, `bench/livevowel/score.py`): 1 |bias| ≤ 0.02; 2 sex difference ≤ 0.03; 3 within-sex r ≥ 0.80; 4 limits of agreement inside ± 0.0733; 5 median repeat SD ≤ 0.03; 6 coverage ≥ 0.90 (windows holding ≥ W/3 of voiced frames); 7 warp slope 0.80–1.20 and ≥ fuse slope − 0.10; 8 F0 copies each ≤ 0.03; 9 native update p95 ≤ 15 ms, labeller p95 ≤ 10 ms, latency 150 + 92.5 + 3 × native p95 + labeller p95 ≤ 300 ms.

## Latency (reported apart from the nine)

The "3 × native p95" of criterion 9 understated the browser, so the browser cost is measured itself: `reso-cost.yml`, headless Chromium at 4× CPU throttle on three GitHub runners that do nothing else, worst-case stream. Before registration, with the shipped labeller (run 50976417411, `bench/livevowel/reso_cost2_x4.json`):

| p95 per update, 4× throttle | host 1 | hosts 2 and 3 |
|---|---|---|
| resonance update, 10 / 20 / 30 s | 10–11 / 11 / 11 ms | 15–20 / 17 / 17 ms |
| labeller | 2.0–2.2 ms | 3.0–3.2 ms |
| pitch update | 5.2–5.5 ms | 6.6–6.9 ms |
| breathiness update (every 200 ms; then in the same worker) | 65–67 ms | 97–101 ms |

- **L1** (must hold before any use): 150 + 92.5 + worst p95 of the update at the chosen window + of the labeller + of the pitch update ≤ 300 ms, re-measured with the retrained labeller. The figures above give about 270 ms. A longer window costs almost nothing, because chunks are measured once.
- **L2** (reported): L1 plus the breathiness update, for the case that the two share a worker. The figures above give about 370 ms: **over the budget** whenever the updates meet. Commit f6f607f, merged while this file was written, gave breathiness its own worker; live resonance must not share it.
- Neither counts the wait for the next 100 ms block or drawing. A throttled server core is not a phone.

## Window rule and decision

On explore, from {10, 20, 30} s:
- W_read = the shortest window at which `APP` passes all nine in the phone **and** the clean arm.
- W_free = the shortest at which `APP` passes all nine in the free arm.

No W_read: phones and clean speech are not confirmed, the confirm speakers stay unused, and the phone arm **fails**. The same for W_free and free speech. With a W_read: freeze (`bench/livevowel/rt_frozen.json`: model sha256, constants, windows, git objects of the code), then phone confirm once and clean confirm once at W_read. The other windows are printed on confirm for information and cannot rescue it.

| Phone (confirm) | Clean (confirm) | Free | Meaning for the app |
|---|---|---|---|
| pass | pass | explore passes | May go to a mockup round for reading aloud at W_read. Free practice waits for a confirm on new speakers (options above). |
| pass | pass | explore fails | May go to a mockup round **for reading aloud only**; not in free practice. |
| pass | fail | any | Not shown: the retrained labeller lost what clean microphones had. |
| fail (confirm, or no W_read) | any | any | Not shown anywhere: people use their own devices. A free-speech pass alone does not change this. |

Every "may" also needs L1. The labeller file is replaced in the app only by the lead's decision.

## Predictions (before training)

| | Expected |
|---|---|
| Label checks | right-vowel recall on `check` speakers: shipped 0.40–0.55, retrained 0.55–0.68; stage A clean kept precision within 0.02 of the shipped model |
| Phone, 10 s | coverage 0.80–0.95, limits ± 8–10 %; fails limits |
| Phone, 20 / 30 s | coverage ≥ 0.92; limits ± 7–9 % / ± 6.5–8.5 % (readings before the window fills keep them wide); repeat SD 0.015–0.025 |
| Clean, 20 / 30 s | passes: 80 % |
| Free, 30 s | coverage ≥ 0.90; limits ± 8–10 %; passes explore: 15 % |
| A W_read exists | 50 % |
| Phone confirm passes, given a W_read | 50 % (20 explore speakers are few) |
| Read-aloud use supported in the end | 22 % |
| `OLD` at 30 s on phones | fails (coverage or limits): 80 % |

## Procedure

1. Commit this file and the code. Rehearsed before registration on synthetic audio only (the app's fixture through `rt_prep.py` and `vocalotl-livevowel --windows`; scorer, guard, pick and training examples in unit tests). Read before registration: counts of the Common Voice session table (run 50976420767), no audio. By mistake `stage=pack` was dispatched once before this file was committed, on an earlier picker (run 50978430484, training sessions of 8 to 19 clips): cancelled while it was still fetching clips; it stored a speaker list (`livereso2_speakers.txt`, still in the private release, used by nothing) and nothing else. The list is drawn again under the rule above, as `livereso2_speakers_v2.txt` (the order, and so the explore and confirm speakers, is the same).
2. `live-vowel2-train.yml` `stage=pack`, then `stage=train`; label checks.
3. `reso-cost.yml` with the trained model.
4. `live-reso2.yml split=explore` (the three arms). A code bug may be fixed and explore repeated; both runs are reported.
5. Freeze. Then once each, if there is a W_read: `split=confirm arm=phone`, `split=confirm arm=clean`. The guard (`rt_guard.py`) refuses other code, another model, a re-run and a second scoring.
6. Results in `docs/research/live-vowels-2-results.md`, predictions next to outcomes.

## Limits

- Live and reference readings come from the same audio: this tests the live estimator against the saved-take method, not take-to-take change.
- Three windows are tried on 20 speakers per arm; the choice can be lucky, which is what confirm is for.
- Common Voice: short read sentences, MP3, unknown devices ("phone" stands for people's own phones and computers), and people who record 40 clips in a sitting.
- The calibration constant comes from the three arms together and could favour none of them exactly.
- One training run, one seed.
