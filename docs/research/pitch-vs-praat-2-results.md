# Pitch against Praat, repeated with the pitch the app uses now (2026-12-23)

Rules: `prereg-pitch-vs-praat-2.md`. Script: `data/validation/scripts/pitch_vs_praat.py`. Numbers: `data/validation/results/pitch_vs_praat.v3.json` (aggregates; the file to test the accuracy page against). Dev folds only.

**For 19 of 20 voices, the pitch the app uses now is between 0.3 semitones below and 1.0 above Praat's.** The spread below Praat, which came from mains hum and frames stuck at the tracker's floor, is mostly gone.

Difference per voice, ours minus Praat, in semitones; LibriSpeech and VCTK together, 7,863 utterances.

| method | voices | number | median | middle 50 % | middle 95 % | within 1 st | within 2 st |
|---|---|---|---|---|---|---|---|
| first (2026-12-12) | F | 952 | +0.07 | -0.11 to +0.21 | -1.59 to +0.82 | 92.9 % | 97.7 % |
| | M | 1,014 | +0.08 | -0.11 to +0.26 | -1.60 to +1.23 | 90.5 % | 97.3 % |
| | all | 1,966 | +0.08 | -0.11 to +0.23 | -1.61 to +1.10 | 91.7 % | 97.5 % |
| **current (gated)** | F | 952 | +0.15 | +0.05 to +0.26 | -0.23 to +0.84 | 97.9 % | 98.7 % |
| | M | 1,014 | +0.10 | +0.00 to +0.24 | -0.42 to +1.00 | 96.8 % | 99.0 % |
| | all | 1,966 | +0.12 | +0.02 to +0.25 | -0.34 to +0.95 | 97.4 % | 98.9 % |

- Both rows use the same voices, utterances and Praat values; only our value differs. The first row is the old method on today's voices, so it differs a little from the published numbers for 924 F and 992 M (LibriSpeech) and 60 F and 45 M (VCTK), which stay in `data/validation/README.md`.
- Our pitch now sits about 0.1 semitones above Praat's: creaky and floor-locked frames are left out of ours and not of Praat's.
- Agreement is not accuracy: Praat follows hum and creak too, and its values were not cleaned. The utterances are up to 4 per voice, so this says nothing about longer recordings, phones or other rooms.
