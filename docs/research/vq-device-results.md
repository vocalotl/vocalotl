# Results: weight and breathiness across devices (2026-12-21)

Registration: `docs/research/prereg-vq-device.md` (with Amendment 1). Diagnosis, data and literature: `docs/research/vq-device-diagnosis.md`. **Explore only; no confirm set exists, so nothing was scored on confirm and no candidate is accepted.**

## Explore against the registered criteria

| candidate | 1 speakers: ICC of 3-take mean, F / M [95%] | 2 devices (DAPS, iPhone − iPad same room; offset / between-speaker SD) | 3 corpus shift | 4 same measure on studio speech | explore verdict |
|---|---|---|---|---|---|
| W3 (H1\*-H2\*) | 0.79 [0.70, 0.86] / 0.83 [0.77, 0.87]: met | F 0.49–1.21, M 0.21–0.63: **not met** | LibriSpeech within the rule in the original run; not re-run | by construction | fail (2) |
| W3t (token-balanced H1\*-H2\*) | 0.80 [0.71, 0.86] / 0.84 [0.78, 0.88]: met | similar to W3: **not met** | not run | r 0.94 F / 0.99 M, mean diff −0.01 / +0.05 dB: F just under 0.95 | fail (2, 4 in F) |
| A3 (H1\*-A3\*) | 0.77 [0.65, 0.84] / 0.83 [0.76, 0.88]: met | F up to 1.4 (balcony −3.8, living room +4.9 dB, SD 3.49), M up to 1.0: **not met** | original: not met in F | by construction | fail (2, 3) |
| B3 (CPPS) | 0.82 [0.74, 0.89] / 0.85 [0.81, 0.88]: met | F 0.58–2.2, M 0.23–0.86: **not met** | original: not met (Common Voice 1.5–3.5 SD lower) | by construction | fail (2, 3) |

Criterion 1 is the original registered ICC criterion applied to a mean of 3 sessions (Spearman–Brown on the session variance components; all Common Voice dev speakers, new session pass with frames). Criterion 2 uses only DAPS's iPhone-against-iPad pairs (10 speakers per sex, three rooms); studio-against-consumer in DAPS adds loudspeaker playback and room and is far outside for every measure.

## What causes the spread (numbers in the diagnosis)

| H1\*-H2\* spread (SD, dB) | F | M |
|---|---|---|
| same sitting, other sentences | 0.97 | 0.83 |
| other day, same home microphone | 1.94 | 2.16 |
| other Common Voice session (own device, MP3, short clips) | 2.33 | 4.05 |
| ... of which sessions within 1 st of pitch | 2.53 | 2.82 |
| microphone alone (iPhone − iPad offset, same room) | 0.9–2.3 | 0.6–1.8 |
| between voices, one studio microphone (VCTK / DAPS) | 1.51 / 1.87 | 2.77 / 2.83 |

## Decision

No candidate meets the registered criteria, even on explore: averaging 3 takes fixes the random take-to-take part, but the device offset (about 1–2 dB for a close microphone) stays as large as the differences between voices of one sex. Weight and breathiness stay as change against the user's own same-device baseline. A confirm needs new data; the recommended design is a small recording round with the same people on two devices over three days (diagnosis, section 6).
