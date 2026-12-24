# Does pitch still count in a noisy take?

2026-12-24. The app says so for takes under 20 dB. The question: how often is the **median pitch** off by a semitone or more? Development speakers only (LibriSpeech, VCTK), noise added to good takes. A take is sorted by the level **the app measures**. Under 11 dB the app saves no take, so "under 15 dB" is 11 to 15 dB here. This only describes; there is no limit to pass.

## Steady noise: yes

No new run was needed: `recording-problems-results.md` found the median pitch within 0.16 semitones in 95 % of takes under 15 dB, both sexes together. By sex, from the takes of `prereg-band-heard-2.md` (run 51483796126, public takes, scored again with `bench/bandheard/pitch_noise.py`):

| Noise | Measured level | Sex    | Takes              | Median pitch off by 1 semitone or more | 95 % of takes within (semitones) |
| ----- | -------------- | ------ | ------------------ | -------------------------------------- | -------------------------------- |
| white | 15 to 20 dB    | female | 690 of 340 people  | under 2 %                              | 0.2                              |
| white | 15 to 20 dB    | male   | 280 of 130 people  | under 4 %                              | 0.2                              |
| white | 11 to 15 dB    | female | 1320 of 340 people | under 1 %                              | 0.3                              |
| white | 11 to 15 dB    | male   | 510 of 130 people  | under 2 %                              | 0.2                              |
| pink  | 15 to 20 dB    | female | 770 of 340 people  | under 2 %                              | 0.2                              |
| pink  | 15 to 20 dB    | male   | 310 of 130 people  | under 4 %                              | 0.2                              |
| pink  | 11 to 15 dB    | female | 1200 of 340 people | under 1 %                              | 0.3                              |
| pink  | 11 to 15 dB    | male   | 460 of 130 people  | under 3 %                              | 0.3                              |
| talk  | 15 to 20 dB    | female | 680 of 340 people  | 2 %                                    | 0.7                              |
| talk  | 15 to 20 dB    | male   | 280 of 130 people  | under 4 %                              | 0.3                              |
| talk  | 11 to 15 dB    | female | 1320 of 340 people | 7 %                                    | 1.1                              |
| talk  | 11 to 15 dB    | male   | 520 of 130 people  | under 2 %                              | 0.5                              |

"Talk" is steady noise with the colour of the reader's own voice: the hardest case for pitch.

## People talking: not measured before

Planned before the run: 334 LibriSpeech speakers of the first band studies, each take with three backgrounds at 12, 15 and 18 dB (`bench/bandheard/babble.py`): a real cafeteria (DEMAND), four other readers, and one other reader, like a TV or a person in the room.

Expected: cafeteria and four readers as "talk" or a little worse. One reader is the worst: over 5 % at 11 to 15 dB, more often for women, whose pitch another, lower voice can pull down.
