# Pre-registration DRAFT: pilot measurement modules (2026-12-21)

**DRAFT, not frozen.** Nothing here is registered until the owner approves it and it is committed again with "frozen" in the title, before any pilot value is looked at. Style follows `docs/research/prereg-live-resonance.md`. Modules: `modules.md`. All analyses are **pooled**: no sex or gender cells (the app does not know either; participants are not asked).

## Common rules (all modules)

- Data: export files sent by participants (module c: audio with opt-in A). Pilot participants only; no corpus, no locked set.
- App rules for a usable value (`voice.ts`, `voicequality.ts`): weight finite, at least 150 corrected frames, a tracked pitch; breathiness at least 1000 CPPS frames; resonance and pitch as `change.ts`.
- Bootstrap over participants, 2,000 draws, percentile 95 %, seed 20261221. Decisions use the stated value.
- **Scorable** with at least 30 participants. Not scorable: descriptive report only, **no app change**.
- Blind until scoring: before the window closes only counts of usable files are looked at, never values.
- **Stopping:** the window closes at 40 enrolled per module or on [date], whichever is first. Each module is scored **once** after the last export. A code bug found at scoring is fixed, committed and reported.
- Days with voice training in the 2 hours before, illness reported, or a changed setup key are dropped and counted.

## a. Same-device multi-day bands (weight, breathiness)

**Hypothesis:** day-to-day change on one phone or computer is about the LibriSpeech multi-day band (5.0 / 2.6 dB, `docs/research/vq-multiday-results.md`): larger than same-day (3.2 / 2.8 dB) and smaller than cross-session with device changes (10.9 / 2.74 dB). The 5.0 / 2.6 dB bands are already shipped and not provisional (`vq-multiday-results.md`); this module checks them on phones.

| Item | Rule |
|---|---|
| Unit | participant with usable values on 4 different days, one setup key (`setupOf`), Rainbow |
| Statistic | e = day 4 − mean(days 1-3), as the app compares; **band = 1.96 · SD(e)** |
| Pitch gate | day 4 within 3.8 st of the baseline median pitch (as the app); dropped pairs counted |
| Secondary | day 5 − mean(days 1-3); pair SDC (day 2 − day 1); robust SDC; mean e (drift) |

| # | Decision (weight and breathiness separately) |
|---|---|
| 1 | Not scorable: bands unchanged |
| 2 | Scorable: `VQ_BAND_DB` = upper 95 % end of the band, rounded up to 0.1 dB, **in either direction** (this is the question the band answers) |
| 3 | **Moot (2026-12-21).** The 5.0 / 2.6 dB bands are no longer provisional: the registered LibriSpeech multi-day study dropped the flag under its rule 4 (`docs/research/vq-multiday-results.md`). Nothing is left to drop. Phones (iOS + Android) and desktop are still reported separately, descriptively, when each has at least 10 participants; a platform band more than 1.5x the shipped one goes to the owner as a question, with no automatic app change |

**Predictions:** weight 4-8 dB; breathiness 2.0-3.5 dB; phone band larger than desktop.

## b. Four passages

**Hypothesis:** pitch is comparable across the four texts; resonance is not, for at least one text (as VCTK).

| Item | Rule |
|---|---|
| Unit | participant with usable readings of Rainbow and text P on 2 days, same setup |
| Text effect | d_i = mean over the 2 days of (P − Rainbow), same day |
| Day noise | e ~ N(0, SD of (Rainbow day 2 − day 1)) from the same participants |
| False-claim rate | mean over i of P(\|e + d_i\| > T); T = 3.8 st (pitch), 7.6 % (resonance) |
| Reference | same rate with d = 0 |

| # | Criterion (per text P vs Rainbow) | Pass |
|---|---|---|
| 1 | False-claim rate, pitch | ≤ 5 % |
| 2 | False-claim rate, resonance | ≤ 5 % |
| 3 | Alignment gate (words found ≥ 80 %, garbage ≤ 25 %) on human readings | ≥ 95 % of readings |

**Decision:** P passes 1-3 → proposal to drop "Not compared · Different text" for P and Rainbow (owner approves). Fails → rule stays. Secondary: the same for pairs of non-Rainbow texts; per-text mean shifts; 3 alone reported for every text.

**Predictions:** pitch passes all three texts; resonance fails at least one (North Wind most likely: most AE and ER tokens); alignment passes all three.

## c. Held "ee" for live resonance — **pending owner decision**

Run only if the owner decides to pursue live resonance.

**Hypothesis:** the L3 /IY/ estimator (`crates/dsp/src/live.rs`, frozen) on real held vowels of 1-2 s agrees with the same day's Rainbow check-in within the change threshold.

| Item | Rule |
|---|---|
| Reference R | fuse of the same day's Rainbow check-in (different audio: stricter than the stand-in test) |
| Calibration | first 10 participants with usable audio = explore (one constant); the rest = confirm |
| Copies | WORLD envelope ×0.90, 0.95, 1.05, 1.10 and F0 ×0.70, ×1.40 of the comfortable holds |

Criteria on confirm (each must hold; ln units, 0.0733 = 7.6 %), as `prereg-live-resonance.md`:

| # | Quantity | Pass |
|---|---|---|
| 1 | Bias, mean (mean live − R) | \|bias\| ≤ 0.02 |
| 2 | Bias by pitch half (above/below the median pitch) | difference ≤ 0.03 |
| 3 | Correlation of mean live with R | r ≥ 0.80 |
| 4 | Limits of agreement of single readings | inside ± 0.0733 |
| 5 | Repeat SD over the 5 holds, median | ≤ 0.03 |
| 6 | Coverage (holds ≥ 0.5 s voiced with a reading) | ≥ 0.90 |
| 7 | Warp slope | 0.80-1.20 |
| 8 | F0 copies: live − fuse response | each ≤ 0.03 |
| 9 | p95 cost ≤ 15 ms, latency ≤ 250 ms | both |

Criterion 2 replaces the sex split of the earlier test (no sex asked). Secondary: the higher and lower holds (real pitch change).

**Decision:** confirm scorable (≥ 30) and all 9 pass → held-"ee" live resonance may enter the resonance drill, after mockups. Otherwise not shipped.

**Predictions:** fails on 4 (take-to-take noise of R adds about 3-4 %); 6 passes on held vowels. Don't ship 70 %.
