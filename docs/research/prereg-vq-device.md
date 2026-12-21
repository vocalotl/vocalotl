# Pre-registration: comparing weight and breathiness with other voices across devices

Registered 2026-12-21, before any confirm data is scored. Diagnosis and literature: `docs/research/vq-device-diagnosis.md`. Earlier failure: `docs/research/prereg-voice-quality-comparison.md`, `docs/research/voice-quality-comparison-results.md` (within-sex ICC 0.35–0.66 < 0.70). Owner (2026-12-21): "I'm skeptical that the recording device has SUCH a strong impact to make vocal weight unmeasurable across devices. Research more thoroughly into a solution for this."

## What the diagnosis changed

The candidates below were chosen **after** looking at all Common Voice dev speakers (folds 0–3, explore and the earlier confirm), the LibriSpeech channel simulation and DAPS. That is exploration: none of those data can confirm a candidate. The diagnosis showed:
- the cross-session spread of one reading is mostly not the device: pairs with the same native sample rate vary almost as much as pairs with a change, F0 band does not change it, and the channel simulation moves H1\*-H2\* mainly by an **offset** that stays with the device;
- the spread that is left (day, sentences, short clips, formant-ceiling changes between takes) is random from take to take, so averaging takes reduces it;
- a fixed device offset is large only where the device cuts the low frequencies near H1 (high-pass at 120–160 Hz: −3 to −6 dB for men, −0.5 to −1.3 dB for women); MP3 moves H1\*-H2\* by under 0.4 dB SD but CPPS by −0.4 (64 kbit/s) to −1.6 dB (32 kbit/s).

## Candidates (fixed now)

Per take, the app's reading and usable rule (150 corrected frames for weight, 1000 vowel frames for CPPS) as today; the candidate is the **mean of the user's 3 most recent usable takes on separate days** (the "usual" the app already keeps):
- **W3**: H1\*-H2\* (`h1h2_star_db`), mean of 3 takes;
- **W3t**: H1\*-H2\* as the mean of per-token medians (`h12_tm` in `bench/vq_device/measures.py`: each vowel token counts once), mean of 3 takes;
- **A3**: H1\*-A3\* (`h1a3_star_db`), mean of 3 takes;
- **B3**: CPPS (vowels, `cpps_praat_vowels_db`), mean of 3 takes.

Dropped after explore, recorded here so they are not tried again as new: the F0-sweep low-frequency roll-off fit (`h12_lf`: it adds 1–5 dB of noise and removes real differences between speakers, ICC 0.35 F / 0.46 M on all dev), H2\*-H4\* (ICC of a 3-take mean still 0.62–0.65), single-take readings of any measure (all four fail again on the new pass).

## Criteria (all must hold, per measure, in both sexes)

1. **Speakers (the original criterion, applied to the 3-take mean).** On held-out Common Voice speakers with at least 2 usable sessions, sessions per the original registration: within-sex ICC of the mean of 3 sessions at least 0.70, lower end of the 2,000-draw speaker-bootstrap 95% interval at least 0.60, SDC of the 3-session mean at most 0.70 times the between-speaker 10th–90th range; at least 60 speakers per sex. The ICC of a 3-session mean is computed from the one-way variance components of the single sessions (Spearman–Brown, `bench/vq_device/cv_icc.py --k 3`), as no Common Voice speaker has 6 usable sessions.
2. **Devices.** On same-speech recordings by studio and consumer devices not used in explore: for every consumer device, |mean offset against the studio reading| at most 0.5 and SD of the offset at most 0.5 times the between-speaker SD of the studio readings in that sex. An offset that a mean of takes cannot remove is a device bias; this is the test the earlier registration did not have.
3. **Corpus shift**: as the original (stratified by F0 tercile, shift within 0.5 and interval within 1.0 between-speaker SD) before LibriSpeech or VCTK may serve as the reference scale; otherwise the reference is Common Voice-derived.
4. **Still the same measure on studio speech**: on clean LibriSpeech takes, a per-take candidate reading (W3t) correlates r ≥ 0.95 within sex with the app's reading and differs by at most 0.5 dB on average. W3, A3 and B3 are the app's readings per take and meet this by construction.

## Data

- Explore (used, may be re-run): Common Voice dev folds 0–3, all speakers, new session pass with weight frames (19 runs of `extract-cues` with `weight_frames=true`, private release `cv-sessions`, files `*_frames.jsonl`; current dsp and aligner, so single-session values differ from the 2026-12-17 pass); LibriSpeech dev takes through simulated channels and DAPS script 1 (`vq-device.yml`).
- Confirm: **none available.** Every Common Voice speaker of the nine subsets is in folds 0–3 (explored), fold 4 or the M3 test list (locked for other questions; the brief forbids any speaker of a locked list). No other public same-speech multi-device corpus with real phones is known to us besides DAPS. Confirm therefore needs an owner decision: (a) new Common Voice speakers (a later release or the English subsets not fetched), (b) a small multi-device recording round (the same people reading the passage on a phone and a laptop on three days), or (c) another corpus. Nothing is scored on a locked set.

## Predictions (from explore)

- W3, A3 and B3 pass criterion 1 (explore ICC 0.77–0.85, lower ends 0.65–0.81); W3 in F is the closest (0.79 [0.70, 0.86]).
- Criterion 2 fails for H1\*-H2\* and H1\*-A3\* in men on devices with a low-frequency cut near 100–160 Hz and passes in women; B3 is affected mainly by noise and lossy coding, not by the microphone.
- Corpus shift: as the original (H1\*-H2\* within the rule against LibriSpeech, CPPS not).

## Decision rule

A measure that passes 1–4 on confirm may be shown against other voices with its interval, only once the user has 3 usable takes, after an owner-approved mockup. Otherwise it stays as change against the user's own baseline. Nothing is re-tuned after confirm.

## Amendment 1 (2026-12-21, end of explore; nothing scored on confirm)

- Also dropped on explore: H1\*-H2\* normalised to a fixed F0 (robust within-take fit on log F0, read at 200 Hz F / 120 Hz M): ICC 0.52 F, 0.57 M, worse than the plain reading.
- DAPS consumer versions are loudspeaker playback in rooms: against the studio they add loudspeaker, room and distance to the device. Only iPhone against iPad in the same room isolates the microphone. A confirm set for criterion 2 must be live talkers at the app's distance (diagnosis, section 6, option 1).
- Explore outcome: criterion 1 met by W3, W3t, A3 and B3 in both sexes; criterion 2 not met by any (iPhone − iPad offsets 0.5–1.2 between-speaker SD for H1\*-H2\* in women, up to 0.63 in men; larger for CPPS); criterion 4 met by W3t (r 0.94 F, 0.99 M; mean difference −0.01 and +0.05 dB on clean LibriSpeech takes; F is 0.94, just under 0.95). Full numbers: `docs/research/vq-device-results.md`.
- Confirm is not run: no unused held-out set exists. Waiting for the owner's decision.

## Erratum (2026-12-21, after an independent review; the registration above is unchanged)

- **Amendment 1, criterion 4.** "Criterion 4 met by W3t (r 0.94 F … just under 0.95)" is wrong. r 0.94 is below the registered 0.95, so **criterion 4 fails for W3t in women**. On the 76 LibriSpeech speakers that are on no locked list (simulation re-run, see below), r = 0.92 in women and 0.99 in men.
- **Refuted prediction.** "Criterion 2 … passes in women" is refuted on explore. The iPhone − iPad offsets for H1\*-H2\* in women are 0.49–1.21 between-speaker SD, above the 0.5 limit.
- **Projected, not observed.** The ICC of a 3-session mean (criterion 1, the predictions and Amendment 1) is a Spearman–Brown projection from the single-session variance components, not an observed mean of 3 sessions. It assumes independent session errors of equal variance. Common Voice sessions are gaps in clip numbers, not guaranteed separate days. The lower end for W3 in women is 0.695, not 0.70.
- **"What the diagnosis changed" overstated the device point.** The sample-rate proxy is weak and leans towards "no effect" (10 F, 40 M pairs). In men the rate-change pairs imply a device component of about 3 dB SD. The statement holds for women only (`vq-device-diagnosis.md`, section 1).
- **Locked-list speakers.** The channel simulation cited above read 55 speakers of the spent M1 lists (`locked-list-incident-2026-12-21.md`). On the clean re-run: high-pass at 120–160 Hz −3.4 to −5.9 dB in men, −0.6 to −1.4 dB in women. MP3 moves H1\*-H2\* with an SD of at most 0.41 dB, and CPPS by −0.4 (64 kbit/s) to −1.8 dB (32 kbit/s). No pass/fail result changes.
- **DAPS iPhone − iPad** (Amendment 1, criterion 2) is device plus position in a far-field room, not the microphone alone.
