# Rules: pitch against Praat, repeated with the pitch the app uses now (2026-12-23)

Written before the new numbers were computed. Dev folds only. The comparison of 2026-12-12 (`data/validation/README.md`, `results/audio.json`) used the first pitch method: every frame, hum and tracker floor included. The app now leaves out frames at the tracker floor, frames outside speech, and mains hum (`f0g_median_hz`).

- **Same as before:** the same utterances (role `second` of `selection.v1.tsv`, up to 4 per speaker), the same Praat values (autocorrelation, 60 to 500 Hz, 10 ms; the stored artifacts of run 48992569409, not recomputed), the same statistic: per speaker the mean over utterances of the utterance medians in Hz, then ours minus Praat in semitones.
- **Changed:** only our value, now `f0g_median_hz` of the same utterance in the v3 tables. Praat's side is not gated or cleaned.
- **Speakers:** the voices on the map now that were dev speakers then. Speakers excluded since are left out, and the ten moved from the test fold later have no Praat value. The old method is recomputed on the same speakers, so the change is not a change of speakers; the published old numbers stay in place.
- **Reported** for F, M and all, LibriSpeech and VCTK together and apart: n, median, middle 50 %, middle 95 % of the difference, and the share within 1 and within 2 semitones. An utterance missing on either side is left out on both.
- No pass mark: whatever comes out is reported. Aggregates only, no count under 10.
