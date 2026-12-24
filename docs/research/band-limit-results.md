# Results: the band-limit check on 16 kHz recordings (2026-12-21)

Pre-registration: `docs/research/prereg-band-limit.md` (commit e563063, before any registered take was built and before the change). Change: commit 9e54a99 (`crates/dsp/src/checks.rs` `band_findings`: a band limit must also cut the speech spectrum by 20 dB). Run **50864276983** (workflow `band-limit`, commit 35bedeb, input `before` = e563063; all 16 jobs succeeded), scored once by `bench/bandlimit/score.py`. Outputs (artifact `bandlimit-score`): `bandlimit.md` sha256 `45b3879521e0d281a6c1430552970224409a959db9a116e0171484d2359f3e3b`, `bandlimit.json` sha256 `1fa1f17e03649fd2efcbfafba866433fee877803de7d7b329b557d0018578f71`. Common Voice per-version lines are in the private release `cv-bandlimit` only; everything below is pooled. Common Voice has one take per speaker, so its figures are about people: counts are rounded down to tens ("under 10" below that) and shares are whole percents ("under 5" below 5 %, "over 95" above 95 %), so that no small group can be worked out. An earlier dispatch (run 50864165171) had a mistyped `before` commit and was cancelled: checkout had begun in two jobs (vctk1, vctk2), every job ended within about 15 s, and the run has 0 artifacts. Nothing was measured in it.

**Data.** The rejection-rate takes, rebuilt: VCTK mic1 56 and mic2 55 (fetched at 48 kHz this time), LibriSpeech dev-clean 52 and dev-other 232, Common Voice 510 dev speakers (the same counts as the rejection study), each in seven versions. Errors: none.

## Outcome
**Fail**, on one of 23 registered checks: the note for a 7 kHz edge fired on **91%** of the Common Voice takes (limit 95%; 88-94%). Every other check held:
- **Clean 16 kHz: flagged 52-75% before, under 5% after** (VCTK mic1 65.5% → 0.0%, mic2 58.0% → 0.0%, LibriSpeech dev-clean 74.5% → 0.0%, dev-other 71.5% → 0.5%, Common Voice 52% → under 5%). The "No high sounds" trigger (edge under 5 kHz) fell from 47-66% to under 5%.
- Telephone band and the 8 kHz link: edge under 5 kHz on over 95% of the versions in every class, before and after.
- 5 kHz low-pass: flagged over 95% in every class, before and after (after: 40-69% as an exclusion, the rest as a note at 5 kHz).
- 7 kHz low-pass, own rate: note VCTK mic1 100%, mic2 96.0% (both before and after); Common Voice 88% before, **91% after**.

As registered, the failure is reported as it came out and no rule is tuned on these data without an amendment. The change is in main (commit 9e54a99); whether it stays is a lead decision (below).

## Tables (score.py, verbatim)

| Version | Class | Versions | Check ran | Flagged before | Flagged after | Edge < 5 kHz before | after | Note 5-8 kHz before | after |
|---|---|---|---|---|---|---|---|---|---|
| clean, 16 kHz | VCTK mic1 | 56 | 98.2% | 65.5% | 0.0% | 63.6% | 0.0% | 1.8% | 0.0% |
| clean, 16 kHz | VCTK mic2 | 55 | 90.9% | 58.0% | 0.0% | 54.0% | 0.0% | 4.0% | 0.0% |
| clean, 16 kHz | LibriSpeech dev-clean | 52 | 90.4% | 74.5% | 0.0% | 66.0% | 0.0% | 8.5% | 0.0% |
| clean, 16 kHz | LibriSpeech dev-other | 232 | 83.2% | 71.5% | 0.5% | 64.8% | 0.0% | 6.7% | 0.5% |
| clean, 16 kHz | Common Voice | 510 | 87% | 52% | under 5% | 47% | under 5% | under 5% | under 5% |
| telephone band 300-3400 Hz, 16 kHz | VCTK mic1 | 56 | 96.4% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| telephone band 300-3400 Hz, 16 kHz | VCTK mic2 | 55 | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| telephone band 300-3400 Hz, 16 kHz | LibriSpeech dev-clean | 52 | 94.2% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| telephone band 300-3400 Hz, 16 kHz | LibriSpeech dev-other | 232 | 79.3% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| telephone band 300-3400 Hz, 16 kHz | Common Voice | 510 | 85% | over 95% | over 95% | over 95% | over 95% | under 5% | under 5% |
| 8 kHz link (4 kHz), 16 kHz | VCTK mic1 | 56 | 98.2% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| 8 kHz link (4 kHz), 16 kHz | VCTK mic2 | 55 | 92.7% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| 8 kHz link (4 kHz), 16 kHz | LibriSpeech dev-clean | 52 | 90.4% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| 8 kHz link (4 kHz), 16 kHz | LibriSpeech dev-other | 232 | 82.8% | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| 8 kHz link (4 kHz), 16 kHz | Common Voice | 510 | 87% | over 95% | over 95% | over 95% | over 95% | under 5% | under 5% |
| 5 kHz low-pass, 16 kHz | VCTK mic1 | 56 | 98.2% | 100.0% | 100.0% | 100.0% | 69.1% | 0.0% | 30.9% |
| 5 kHz low-pass, 16 kHz | VCTK mic2 | 55 | 92.7% | 100.0% | 100.0% | 100.0% | 60.8% | 0.0% | 39.2% |
| 5 kHz low-pass, 16 kHz | LibriSpeech dev-clean | 52 | 90.4% | 100.0% | 100.0% | 100.0% | 53.2% | 0.0% | 46.8% |
| 5 kHz low-pass, 16 kHz | LibriSpeech dev-other | 232 | 83.6% | 100.0% | 100.0% | 99.5% | 55.7% | 0.5% | 44.3% |
| 5 kHz low-pass, 16 kHz | Common Voice | 510 | 87% | over 95% | over 95% | over 95% | 40% | under 5% | 60% |
| clean, own rate (32 kHz or more) | VCTK mic1 | 56 | 98.2% | 1.8% | 0.0% | 0.0% | 0.0% | 1.8% | 0.0% |
| clean, own rate (32 kHz or more) | VCTK mic2 | 55 | 90.9% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| clean, own rate (32 kHz or more) | Common Voice | 510 | 88% | 72% | 61% | 6% | under 5% | 9% | 7% |
| 7 kHz low-pass, own rate | VCTK mic1 | 56 | 98.2% | 100.0% | 100.0% | 0.0% | 0.0% | 100.0% | 100.0% |
| 7 kHz low-pass, own rate | VCTK mic2 | 55 | 90.9% | 96.0% | 96.0% | 0.0% | 0.0% | 96.0% | 96.0% |
| 7 kHz low-pass, own rate | Common Voice | 510 | 87% | 94% | 92% | 7% | under 5% | 88% | 91% |
| 16 kHz link (8 kHz), own rate | VCTK mic1 | 56 | 98.2% | 87.3% | 78.2% | 0.0% | 0.0% | 36.4% | 1.8% |
| 16 kHz link (8 kHz), own rate | VCTK mic2 | 55 | 90.9% | 70.0% | 50.0% | 0.0% | 0.0% | 32.0% | 0.0% |
| 16 kHz link (8 kHz), own rate | Common Voice | 510 | 87% | 85% | 70% | 6% | under 5% | 58% | 30% |

Registered criteria: 22 of 23 hold; the failing one is "7 kHz low-pass, own rate | Common Voice | note | 91% | 88%-94% | >= 95.0% | **no**" (VCTK mic2 holds at 96.0%, 89.1%-100.0%). Full table in `bandlimit.md`.

## Readings
- **The cause is confirmed.** On clean 16 kHz takes the old pause-only rule flagged 52-75%, nearly all under 5 kHz; the speech condition clears them (under 5% left) without losing a single telephone-band, 8 kHz-link or 5 kHz version. At the 48 kHz rate the same VCTK audio was flagged on 0-1.8% before: the 6.9 dB allowance at 16 kHz, not the audio, made the difference.
- **The failure is the pause condition, which the change kept.** On Common Voice (MP3) the 7 kHz versions that get no note (9% of the versions after) are mostly not flagged at all (8% of all versions after; 6% of all versions before): their pause noise is already emptied by the codec below 7 kHz, so the pause spectrum shows no 16.4 dB fall at 7 kHz. Before the change part of these were flagged at a lower, pause-only edge (an exclusion, 7%); after it they are not (under 5%). The note rate rose from 88% to 91% but stayed under 95%.
- **Common Voice at its own rate is flagged often (61% after, 72% before), mostly at an edge of 8 kHz or more** (53% after): MP3 encoders cut the top of the band. That edge cannot reach the 16 kHz analysis and gives no note or exclusion. Exclusions fell from 6% to under 5%, notes from 9% to 7%.
- The 16 kHz link (mSBC-like) at the own rate is flagged at its edge of about 8 kHz; the note (edges under 8 kHz) fires less after the change (VCTK 0-1.8%, Common Voice 30%), as the design intends for an edge at 8 kHz.
- The check ran on 79-100% of the versions (it needs a 0.6 s pause; digital-silence pauses make it inconclusive).

## Predictions
| Prediction | Outcome |
|---|---|
| Before, clean16 flagged: VCTK 45-85%, LibriSpeech 50-80%, Common Voice 20-60% | 65.5/58.0%, 74.5/71.5%, 52% (hit) |
| Before, almost all edges at 3-3.5 kHz | 135 of the 238 flagged clean16 versions (57%) were at 3-3.5 kHz (77 at 3 kHz, 58 at 3.5 kHz; 45 at 4, 38 at 4.5, 20 at 5 kHz), from the public `bands-*` artifacts of this run, four corpora pooled (missed: not almost all); 89-97% of the flags were under 5 kHz |
| After, clean16 flagged 0-3% in every class | under 5% (hit) |
| tel16 and lp4_16 excluded 98-100%; lp5_16 flagged 97-100%, about half as notes, before and after | over 95%; over 95%; notes after 31-60% (hit), before under 5% (missed): partly missed |
| lp7_48 note 97-100% | VCTK mic1 100% (hit), mic2 96.0% (missed, under 97%), Common Voice 91% (missed) |
| clean48 flagged before: VCTK 0-5%, Common Voice 3-10%; after 0-3% | VCTK 1.8/0% → 0% (hit); Common Voice 72% → 61% (missed: MP3 edges at 8 kHz or more) |
| The check runs on 70-100% of the versions | 79.3-100% (hit) |
| Overall pass (75%) | fail |

## Lead decisions
1. **Keep or revert commit 9e54a99.** The rule failed one registered check, but on every outcome it is as good as or better than the rule it replaced (the failing rate rose from 88% to 91%). Recommendation: keep.
2. **The Common Voice 7 kHz case needs an amendment before any further change**, for example a pause condition measured from the speech cut rather than from the two bands below it. Any such rule must be pre-registered and scored on data not used here.

## Limits
As registered: degradations are simulated; corpora, not the live browser path; Common Voice takes are joined MP3 clips. VCTK was fetched at 48 kHz and resampled to 16 kHz here (the rejection study resampled the FLAC directly to 16 kHz). The 20 dB speech threshold was chosen on a LibriSpeech train-clean-100 diagnosis set, not on these takes. No locked set was read.
The spectra use evenly spread 20 ms frames: `band_spectrum` takes every `max(len / max, 1)`-th frame, so up to 2 x max - 1 spectra, not at most max (119 for the pause and 239 for the speech, not 60 and 120). The behaviour is unchanged; only the wording in the pre-registration and the code comments was imprecise (erratum in the pre-registration).

Later change (2026-12-22, not scored here): windows with a capture dropout are left out of the speech spectrum; see the amendment and the note below it in `docs/research/prereg-band-limit.md`.

**Score files (2026-12-24):** `bandlimit.md` and `bandlimit.json` of run 50864276983 are now in the private repository `vocalotl/vocalotl-data`, folder `study-scores/`; the public artifact is deleted, because its unrounded shares gave Common Voice counts under 10.
