# Pre-registration: the band-limit check on 16 kHz recordings (2026-12-21)

Registered and committed before any registered take below was built or measured, and before the change is committed. Code: `bench/bandlimit/` (versions `variants.py`, the app's check before and after `bands.mjs`, scoring `score.py`; synthetic tests `test_variants.py`, `test_score.py`), the rejection-rate study's takes (`bench/rejection/takes.py`, `fetch_vctk.py`, now with a rate argument so VCTK is fetched at its own 48 kHz), workflow `.github/workflows/band-limit.yml` (one dispatch builds, measures and scores; input `before` = this commit). Results go to `docs/research/band-limit-results.md`. Scored once.

## Why
The rejection-rate study (`docs/research/rejection-rate-results.md`, run 50847234862) found resonance "Not compared" on 45-64% and weight on 51-64% of the saved VCTK and LibriSpeech dev takes, mostly "No high sounds" (a band-limit edge under 5 kHz), against about 5% of the Common Voice takes. The VCTK and LibriSpeech takes were at 16 kHz; the Common Voice takes at their own rate (mostly 48 kHz). The app leaves resonance and weight out under a 5 kHz edge (`app/src/lib/quality.ts` lines 283, 403-413), so the check costs 16 kHz files and 16 kHz Bluetooth microphones two of the four measures.

## Cause (code and a diagnosis set outside the registered data)
The check (`crates/dsp/src/checks.rs` at commit e7a07bd) reads only the **pause spectrum** (lines 424-466: 2048-point frames from the pause runs, 500 Hz bands) and calls a band limit at the first band b from 3 kHz up where every pause band from b+1 to the anti-alias edge lies `t = 6 log2(edge / 3000)` dB under the mean of the two bands below b (lines 131-140). The doc comment (line 125) derives t as the largest fall of brown noise (6 dB per octave) over the whole range from 3 kHz to the edge. Two faults:
1. **t does not bound what is compared.** The fall is measured from 2-3 kHz to the strongest band just above the cut, half an octave away, against an allowance computed for the whole range to the edge: 16.4 dB at 48 kHz (edge 20 kHz) but 6.9 dB at 16 kHz (edge 6.7 kHz). Real pause noise falls faster than brown noise there.
2. **The pause is not the voice.** Lossy coding (LibriSpeech is from LibriVox MP3s; Common Voice is MP3) and noise reduction empty the high bands of quiet stretches only; a microphone or link band limit removes the voice above the edge too. A pause-only rule cannot tell them apart.

Diagnosis set (not registered data; disclosed here because it shaped the rule): LibriSpeech **train-clean-100**, the first 8 speakers of the archive (15 takes of 34 s, one per chapter; train-clean-100 is in no split of `data/splits/m3_speakers.json`, no list under `bench/real/` and not in the rejection study), the dsp check at 16 kHz. The old rule flagged 7 of the 10 takes on which it ran (4 had digital-silence pauses, 1 no 0.6 s pause), all at 3.0-3.5 kHz. Their pause spectra fall 6.9-15.7 dB from 2-3 kHz to the strongest band above the cut (all under the 16.4 dB of 48 kHz: the same audio at 48 kHz would pass), while their speech spectra fall only 1.0-10.1 dB there. The same takes through an 8 kHz link, the telephone band and a 5 kHz low-pass (below) were flagged on every take where the check ran, before and with the rule below; with the rule below no clean take was flagged.

## The change (registered rule)
`band_findings(pause, speech, sr)`: the check also computes the **speech spectrum** (the same 2048-point Hann frames and 500 Hz bands, from up to 120 frames evenly spread over the 20 ms frames at or above the pause threshold) and a band limit at b needs, in addition to the unchanged pause condition, that **every speech band from b+1 to the edge lies at least 20 dB (`SPEECH_DROP_DB`) under the mean of the two speech bands below b**. The cut is the first b where both hold. Digital zero (the Voice Isolation signature), the edge, t and the app's 5 and 8 kHz thresholds are unchanged. Without at least 3 speech frames the pause rule alone applies (as for the stored M0 device pause spectra, which carry no speech spectrum). The speech spectrum is added to the check report (`speech_band_db`). No copy, screen or app rule changes.

Why 20 dB: a filter's stopband is 40 dB or more under its passband (ffmpeg's resampler about 54 dB, a 255-tap Blackman FIR about 74 dB), while ordinary speech keeps fricative energy above 3 kHz (the long-term average speech spectrum falls about 10 dB from 2.5 to 6.3 kHz in spectral density; Byrne et al. 1994, J. Acoust. Soc. Am. 96: 2108; the diagnosis takes 1-10 dB). Chosen before any registered take was measured; not tuned on the registered data.

## Data (dev only; no locked set is read or scored)
The rejection-rate study's takes, built the same way (`bench/rejection/takes.py`): VCTK mic1 and mic2 (the 66 VCTK dev speakers of `bench/recfx/speakers.json`, Rainbow sentences 006-011; fetched at **48 kHz** this time, the corpus rate), LibriSpeech dev-clean and dev-other (the 36 dev speakers of the same list, takes of 34 s, at most 10 per speaker), Common Voice 26.0 dev session speakers pooled over the nine English subsets (folds 0-3, `sessions_speakers_dev.txt` of the private release `cv-sessions`; one 34 s take each, at the clips' own rate). Every locked list stays unread, as in `prereg-rejection-rate.md`.

Versions of each take (`bench/bandlimit/variants.py`; ffmpeg's default resampler as the takes used, linear-phase Blackman FIRs of 255 taps at 16 kHz, scaled with the rate):

| Version | What | Models |
|---|---|---|
| clean16 | the take at 16 kHz (resampled from 48 kHz or the clip rate; LibriSpeech as it is) | a 16 kHz file or a 16 kHz microphone path |
| tel16 | to 8 kHz, 300-3400 Hz band-pass, back to 16 kHz | a phone call |
| lp4_16 | to 8 kHz and back to 16 kHz | a narrowband Bluetooth headset (CVSD) |
| lp5_16 | low-pass at 5 kHz | a 5 kHz band limit |
| clean48 | the take at its own rate (VCTK 48 kHz; Common Voice clips at 32 kHz or more) | the 48 kHz microphone path |
| lp7_48 | own rate, low-pass at 7 kHz | an edge inside the app's 5-8 kHz note range |
| link16_48 | own rate, to 16 kHz and back | a wideband Bluetooth headset (mSBC); its edge sits at about 8 kHz, the top of the note range |

The suggested "8 kHz-lowpassed 48 kHz takes" test is registered as lp7_48 because the app's note range ends below 8 kHz by design (an edge at 8 kHz cannot reach the 16 kHz analysis; `docs/design/bad-recordings.md`), so an 8 kHz edge correctly gets no note; link16_48 is reported without a criterion.

## Measurement
`bench/bandlimit/bands.mjs` loads the app's `app/src/lib/dsp.ts` and `audio.ts` through the app's Vite config in Node and runs the dsp check (`check`, the same call `analyzeTake` makes, at the file's rate) on every version with two WebAssembly builds: **before** (`crates/dsp` at this commit, the same as e7a07bd) and **after** (the commit of the change). Per version: the `bandlimit` finding's status and edge. Outcomes, as the app reads them (`quality.ts`): **flagged** = a band-limit finding (suspect, any edge); **excluded** = an edge under 5 kHz (resonance and weight "Not compared · No high sounds"); **note** = an edge from 5 to 8 kHz.

## Statistics and pass criteria (`score.py`; synthetic test `test_score.py`)
Rates per version and class over the versions on which the check ran (status pass or suspect; the check needs a pause of 0.6 s, and digital-silence pauses make it inconclusive); the share where it ran is reported. Speaker bootstrap 95% intervals (2,000 draws, seed 20261222). Classes with at least 20 versions on which the check ran are scored. Before and after are both reported.

**Pass** = all of these hold after the change, in every scored class:
1. clean16: flagged **≤ 5%** (VCTK mic1, VCTK mic2, LibriSpeech dev-clean, dev-other, Common Voice).
2. tel16 and lp4_16: excluded (edge under 5 kHz) **≥ 95%**.
3. lp5_16: flagged **≥ 95%**.
4. lp7_48: note (edge 5-8 kHz) **≥ 95%** (VCTK mic1, mic2, Common Voice at 32 kHz or more).

Reported without a criterion: clean48 (flagged before and after; the change can only remove findings or move an edge up, never add one) and link16_48.

**If it fails**, the change is not kept as passing: the result is reported as it comes out, and any new rule or threshold on these data needs a written amendment here first. No automatic fallback is registered.

## Predictions
- Before: clean16 flagged VCTK 45-85%, LibriSpeech 50-80%, Common Voice 20-60%; almost all edges at 3-3.5 kHz.
- After: clean16 flagged 0-3% in every class (the rule passes criterion 1: 80%).
- tel16 and lp4_16 excluded 98-100%, lp5_16 flagged 97-100% (about half as notes at 5 kHz), lp7_48 note 97-100%, before and after.
- clean48 flagged before: VCTK 0-5%, Common Voice 3-10%; after 0-3%.
- The check runs on 70-100% of the versions per class (VCTK lowest: trimmed sentences leave few 0.6 s pauses).
- Overall pass: 75%.

## Threats
- Degradations are simulated, not recorded on real phones or Bluetooth headsets; real links add codec noise and gain processing. A real band limit whose noise is added after the filter (an analog stage behind the band limit) keeps the pause condition from holding, before and after alike.
- The speech spectrum mixes vowels and fricatives; a reader with very weak fricatives and a dull microphone could look band-limited; a strongly hissing room could hide a band limit. Neither is measured here.
- Takes are the rejection study's corpus takes (no live browser path; Common Voice joined clips, MP3).

## Erratum (2026-12-21, after scoring; the text above is unchanged)
"From up to 120 frames evenly spread" (and "up to 60" for the pause spectrum in the code comment) is imprecise. `band_spectrum` takes every `max(len / max, 1)`-th frame (integer division), so it can take up to 2 x max - 1 spectra: 119 for the pause and 239 for the speech. The behaviour is as registered and scored; only the description was wrong.

## Amendment (2026-12-22): windows with a capture dropout are left out of the two spectra

Not a threshold change. A 2048-point window that holds a run of exact zeros of at least 1 ms next to signal is skipped in the pause and speech spectra (`has_dropout`, `crates/dsp/src/checks.rs`). Cause, seen in the browser test `app/e2e/band.spec.ts` under load: Chrome's capture filled 10-20 ms of the held vowel with zeros; the step is flat across all bands, and that one window in the mean speech spectrum hid a 4 kHz low-pass (14 of 160 runs). After the change: 300 of 300 runs passed. The registered data were not re-scored; a take without such a run of zeros gives the same spectra as before. Test: `a_dropout_in_the_voice_does_not_hide_a_band_limit`.

## Note on the amendment (2026-12-22, after an independent review of commit 90d881b; the text above is unchanged)

- **The skip now covers speech windows only.** The pause spectrum is again exactly the registered one; this replaces "pause and speech spectra" in the amendment above. In the review's simulations, skipping pause windows turned correct 4 kHz flags into passes on very quiet 16-bit audio, and made a clean hard-gated 16 kHz take a false Voice Isolation finding with a limit at 0 Hz: such audio has runs of exact zeros of its own in its pauses. Tests: `a_very_quiet_low_passed_take_is_still_flagged`, `a_clean_hard_gated_take_is_not_voice_isolation`, `the_pause_spectrum_keeps_windows_with_zeros`.
- **The 1 ms is a new constant** (`DROPOUT_S`), not part of the registered rule. The gaps observed were 10-20 ms.
- **Registered kinds of audio do contain such runs.** The review counted the speech windows skipped: VCTK clean 16 kHz in 0 of 25 takes, VCTK telephone band 5 of 3430 windows, LibriSpeech dev-clean 8 of 6173, dev-other 4 of 7154. It found no changed verdict or edge in 145 public dev takes across all seven registered versions. Common Voice is unmeasured. So the amendment's "a take without such a run of zeros gives the same spectra as before" does not mean the registered data have none.
- **The recovery is partial.** The review reports, under a 4 kHz low-pass at 3 dropouts a second, 1 of 14 takes at 16 kHz and 1 of 6 at 48 kHz.

## Clarification (2026-12-22; the text above is unchanged)

The last figures above count takes where the skip recovered the hidden 4 kHz limit: 1 of 14 at 16 kHz and 1 of 6 at 48 kHz at 3 dropouts a second, and 9 of 14 and 3 of 6 at 10 a second. The review measured them with the skip in both spectra. With speech windows only, it kept every recovery at 16 kHz and lost 3 of the 7 at 48 kHz, all at 6-10 dropouts a second.
