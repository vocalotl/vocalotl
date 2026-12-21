# Pre-registration: live resonance on real held /i/ ("ee") (2026-12-21)

Written and committed before the registered run. Follow-up to `prereg-live-resonance.md` (M4c), whose held-/IY/ candidate L3 came closest: it failed only the lower agreement limit (−0.074 against −0.073) and coverage (0.86), on a stand-in made of short /IY/ cut from read speech (`live-resonance-results.md`). The owner (2026-12-21): don't block on participant recruitment or testing. So this check uses open recordings of real sustained vowels instead of pilot data. No app UI.

## Data

Searched for open sets with sustained /i/ of about 1 s or more from healthy adults, plus read speech from the same speakers. Licences checked at the source on 2026-12-21:

| Set | What it has | Licence (where checked) | Use here |
|---|---|---|---|
| **Saarbrücken Voice Database** (SVD), Zenodo record 16874898, deposited by Essen University Hospital | German. Per session: sustained /a/, /i/, /u/ at normal, low, high and rising-falling pitch, 50 kHz; one sentence ("Guten Morgen, wie geht es Ihnen?"); healthy subset `healthy.zip` (687 sessions). Speaker sex, birth date, recording type: the site's `voice_data.csv` | **CC BY 4.0** (Zenodo API `license: cc-by-4.0`). The site (stimmdb.coli.uni-saarland.de) says "Free to use for reproducible voice science" and points to Zenodo | **Used** |
| **PVQD** (Walden), Mendeley Data 9dz247gnyb v4 | English. 296 files, each sustained /a/, /i/ and the six CAPE-V sentences; demographics (sex, age, voice complaint) and clinician ratings in spreadsheets | **CC BY 4.0** (Mendeley public API `data_licence`) | **Not used now.** It is the better fit (English sentences of the same speaker allow the real saved-take reference), but: (a) the spreadsheets that say who is healthy and their sex are served only by Mendeley, which answers this environment with a Cloudflare challenge (the audio is also on the author's Box folder); (b) the plan reserves PVQD as the locked test of the voice-quality measures (`docs/plan.md`, voice-quality data), so another use needs an owner decision |

Audio is read in place (HTTP range reads of `healthy.zip`, zip CRCs checked) on GitHub Actions and never stored in the repository.

**Speakers** (`bench/held/pick_speakers.py` → `bench/held/speakers.json`): SVD healthy subset, recording type "n" with no pathology, speaker never recorded as pathological, age 18–65, the earliest such session. The session must hold i_n, i_l, i_h, a_n, u_n, and i_n must last ≥ 1.0 s (45 of the first candidates were shorter and skipped). Per sex, ordered by sha256("20261221:held:<speaker>"): first 20 eligible **explore**, next 80 **confirm** (200 speakers; 160 confirm, against 60 in M4c).

## Streams

- **Live stream:** the speaker's held /i/ at normal, low and high pitch (i_n, i_l, i_h; i_n at least 1.0 s), resampled to 16 kHz, joined with 50 ms of silence. A drill could be held at any pitch, and three vowels give at least three non-overlapping 1 s readings.
- **Candidate:** L3 exactly as registered in M4c (`live::Kind::HeldVowel("IY")`): voiced chunks of 0.05–0.15 s, ½ `m0avg` + ½ HSTW with the frozen /IY/ norm and template, 1 s window, readings every 0.1 s, at least 20 frames and 3 chunks. Nothing in it changes.
- **WORLD copies** of all five vowels (as in M4c: envelope warped by 0.90, 0.95, 1.05, 1.10 with F0 kept; F0 × 0.70 and × 1.40 with the envelope kept). F0 search 60–1000 Hz instead of 60–500 Hz, because held /i/ at high pitch passes 500 Hz.
- Code: `bench/held/fetch.py`, `crates/pipeline/src/bin/held.rs` (`vocalotl-held`), `.github/workflows/held-iy.yml`, scorer `bench/held/score.py`.

## Reference: what replaces the saved take, and why

M4c's reference was the saved-take fuse of the same speaker's read English passage. SVD has no English read speech, and the saved take cannot be computed on the German sentence: the aligner and the vowel norms are English. Replacement:

- **R (decisional) = the saved-take fuse of the speaker's held /a/ at normal pitch (a_n).** Same frozen models and code (`analysis::fuse_reading`: BLUE blend of `m0avg` and HSTW, 100 bootstrap draws). The vowel is labelled AA (English norm F1/F2/F3 725/1226/2630 Hz, close to German /a:/). It is cut into tokens of about 0.2 s between 0.1 s after onset and 0.1 s before the end.
  - Why /a/: it is different audio and a different vowel from the /i/ under test. Like the check-in, R does not come from the /i/ itself, so a speaker whose /i/ is unusually spread or fronted shows up as disagreement.
  - Why not /a/ + /u/: a smoke run before registration, on 2 explore speakers (890 F, 31 M), showed held German /u:/ against the frozen UW norm and template (English /u/ is fronted: F2 1526 Hz) at the +0.5 warp bound for both speakers. So /u/ cannot be read with the English models. `ref_au` and `ref_u` stay in the output as diagnostics only. This smoke run is the only data seen before registration.
  - Cost of the replacement: one vowel instead of about ten, so R is noisier than a passage reading and carries /a/-specific articulation. Criteria 3 and 4 are therefore harder than against a passage. A pass is strong evidence; a fail does not separate the estimator from the reference. Hence R_i below.
- **R_i (secondary; used only in the outcome rule) = the same fuse over the three held /i/ (IY tokens):** the offline saved-take measurement of exactly the audio the live estimator sees. Agreement with R_i tests the live estimator itself (chunking, 1 s window, no bootstrap). It is not evidence of agreement with a check-in.
- Calibration constant per reference = median over explore speakers of (mean live reading − reference), subtracted on confirm (as in M4c). A reference at the ±0.5 warp bound counts as not computed.

## Criteria (confirm, 160 speakers; each must hold; ln units, 0.0733 = 7.6 %)

The nine criteria of M4c, against R:

| # | Quantity | Pass | Change from M4c |
|---|---|---|---|
| 1 | Bias: mean over speakers of (mean live − R) | \|bias\| ≤ 0.02 | R as above |
| 2 | Sex difference of that bias (F − M) | ≤ 0.03 in size | – |
| 3 | Within-sex correlation of mean live with R (deviations from sex means, pooled) | r ≥ 0.80 | – |
| 4 | Limits of agreement of single readings, speakers equally weighted: bias ± 1.96 √(between-speaker var + mean within-speaker var) | both inside ± 0.0733 | – |
| 5 | Repeatability: SD of non-overlapping 1 s readings within a speaker (≥ 3 readings), median over speakers | ≤ 0.03 | readings span three pitches (stricter than one held pitch) |
| 6 | Coverage: updates with a reading / updates whose window holds ≥ 0.5 s of voiced frames | ≥ 0.90 | – |
| 7 | Warp slope: live response (copy − original, same vowels) on ln α, through 0 | 0.80–1.20 and ≥ R's slope on the warped /a/ − 0.10 | R's slope instead of the passage fuse's |
| 8 | F0 copies (× 0.70, × 1.40): mean (live response − R response) | each ≤ 0.03 in size | R's response instead of the passage fuse's |
| 9 | Cost: p95 native update cost; latency 150 + 45 + 3 × p95 ms | p95 ≤ 15 ms and latency ≤ 250 ms | – |

Speaker-bootstrap 95 % intervals of the bias and of r are reported; decisions use point values. A quantity that cannot be computed fails.

## Outcome (registered)

- **Ship for a held-"ee" drill:** all nine pass against R. Next step: a mockup round, not a build (the owner's UI process). This document's results page then lists what that round must decide. Before any build, a phone check is still needed (M4c limit).
- **Not shown:** criteria 5–9 pass, and 1–4 pass against R_i (with its own calibration constant), but some of 1–4 fail against R. Then the estimator works on real held vowels but does not agree with a single held /a/. Whether it agrees with a passage check-in stays open. Next step: an English same-speaker reference (PVQD, after the owner's decision on its use and a way to fetch its spreadsheets, or the pilot). Nothing is shipped.
- **Don't ship:** otherwise.

Secondary, not decisional: i_n alone (one held /i/ at normal pitch) against R (coverage, bias, r, limits); `ref_au` and `ref_u` diagnostics.

## Predictions (before running)

| Quantity | Expected |
|---|---|
| Coverage (6) | 0.95–1.00 (long voiced vowels; the stand-in's 0.86 came from 50 ms gaps and short tokens) |
| Repeatability (5) | 0.015–0.035 (three pitches; larynx height moves with pitch) |
| Warp slope (7) | 0.85–1.00; R's slope 0.85–1.0 |
| F0 copies (8) | pass; × 0.70 may lose readings in low male voices (creak floor) |
| r and limits against R (3, 4) | r 0.55–0.75, limits ± 0.08–0.12: one /a/ against one /i/ disagree per speaker |
| r and limits against R_i | r 0.85–0.95, limits ± 0.04–0.07 |
| Cost (9) | pass (4–6 ms p95, as in M4c) |

Overall: not shown 50 %, don't ship 35 %, ship 15 %.

## Procedure

1. Commit this file, the code and the speaker list. Run `held-iy.yml` once.
2. `python3 -I bench/held/score.py bench/held/speakers.json explore held-*.jsonl.gz`: calibration constants and an explore table (may be rerun; a code bug found here is fixed, committed and reported).
3. `… confirm …` once. Results in `docs/research/held-iy-results.md`, predictions next to outcomes.

## Limits

- German speakers and German vowels against English norms and templates; the calibration constant absorbs the mean offset, not dialect differences between speakers.
- Clinic recordings at 50 kHz with a good microphone; phones are worse.
- Held vowels recorded on instruction in a clinic, without feedback; a drill with a live display may change how people hold them.
- The reference is one held /a/, not a passage (above).
