## Takes

| Length | Corpus | Female | Male |
|---|---|---|---|
| long | librispeech | 110 | 50 |
| long | vctk | under 10 | under 10 |
| long | commonvoice | under 10 | under 10 |
| short | librispeech | 110 | 50 |
| short | vctk | under 10 | under 10 |
| short | commonvoice | under 10 | under 10 |

Left out: full-band take not accepted: 10; full-band take less certain: under 10; own band under 7.5 kHz: under 10; versions with an error: under 10.

## Shift against the same take at full band

| Version | Length | Left out | Female: median shift | Female: inside | Male: median shift | Male: inside | Changes side | Mixed voices: inside | Passes |
|---|---|---|---|---|---|---|---|---|---|
| full | long | all | +0.00 [+0.00, +0.00] | 100 % | +0.00 [+0.00, +0.00] | 100 % | 0 % | too few | too few |
| full | long | no s | -0.02 [-0.02, -0.01] | 100 % | +0.02 [+0.00, +0.08] | 91 % | 0 % | too few | no |
| full | long | no s, resonance | +0.00 [-0.01, +0.01] | 98 % | +0.06 [+0.00, +0.13] | 91 % | 0 % | too few | no |
| full | long | no s, resonance, brightness | -0.04 [-0.10, +0.00] | 87 % | +0.00 [-0.02, +0.21] | 72 % | 1 % | too few | no |
| full | long | pitch only | -0.05 [-0.10, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 74 % | 1 % | too few | no |
| full | short | all | +0.00 [+0.00, +0.00] | 100 % | +0.00 [+0.00, +0.00] | 100 % | 0 % | too few | too few |
| full | short | no s | -0.02 [-0.03, -0.01] | 100 % | +0.03 [-0.00, +0.09] | 93 % | 0 % | too few | no |
| full | short | no s, resonance | +0.00 [-0.01, +0.00] | 98 % | +0.09 [+0.03, +0.13] | 90 % | 0 % | too few | no |
| full | short | no s, resonance, brightness | -0.05 [-0.11, -0.00] | 87 % | +0.04 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| full | short | pitch only | -0.06 [-0.16, -0.00] | 86 % | +0.03 [+0.00, +0.18] | 72 % | 1 % | too few | no |
| 3.4 phone | long | all | -1.38 [-1.72, -1.22] | 0 % | – | 58 % | 48 % | too few | too few |
| 3.4 phone | long | no s | -0.92 [-1.23, -0.61] | 33 % | -0.09 [-0.38, +0.00] | 64 % | 26 % | too few | no |
| 3.4 phone | long | no s, resonance | -0.86 [-1.13, -0.62] | 32 % | -0.01 [-0.30, +0.05] | 70 % | 25 % | too few | no |
| 3.4 phone | long | no s, resonance, brightness | -0.36 [-0.63, -0.22] | 57 % | -0.03 [-0.32, +0.14] | 50 % | 18 % | too few | no |
| 3.4 phone | long | pitch only | -0.38 [-0.59, -0.21] | 55 % | -0.01 [-0.27, +0.13] | 54 % | 18 % | too few | no |
| 3.4 phone | short | all | -1.49 [-1.95, -1.26] | 0 % | – | 67 % | 50 % | too few | too few |
| 3.4 phone | short | no s | -0.75 [-1.12, -0.60] | 34 % | -0.05 [-0.28, +0.02] | 79 % | 26 % | too few | no |
| 3.4 phone | short | no s, resonance | -0.93 [-1.18, -0.68] | 33 % | -0.01 [-0.23, +0.09] | 73 % | 30 % | too few | no |
| 3.4 phone | short | no s, resonance, brightness | -0.25 [-0.48, -0.18] | 58 % | +0.00 [-0.20, +0.21] | 57 % | 17 % | too few | no |
| 3.4 phone | short | pitch only | -0.31 [-0.49, -0.19] | 58 % | +0.04 [-0.06, +0.23] | 60 % | 17 % | too few | no |
| 3.4 gentle | long | all | -0.34 [-0.47, -0.25] | 71 % | -0.15 [-0.16, -0.12] | 95 % | 3 % | too few | no |
| 3.4 gentle | long | no s | -0.13 [-0.16, -0.10] | 97 % | +0.00 [-0.04, +0.03] | 95 % | 1 % | too few | no |
| 3.4 gentle | long | no s, resonance | -0.04 [-0.07, -0.02] | 96 % | +0.07 [+0.01, +0.14] | 93 % | 1 % | too few | no |
| 3.4 gentle | long | no s, resonance, brightness | -0.05 [-0.10, +0.00] | 88 % | +0.00 [-0.02, +0.21] | 72 % | 1 % | too few | no |
| 3.4 gentle | long | pitch only | -0.05 [-0.10, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 72 % | 1 % | too few | no |
| 3.4 gentle | short | all | -0.34 [-0.40, -0.22] | 74 % | -0.11 [-0.15, -0.06] | 95 % | 4 % | too few | no |
| 3.4 gentle | short | no s | -0.14 [-0.16, -0.10] | 98 % | +0.00 [-0.06, +0.04] | 93 % | 1 % | too few | no |
| 3.4 gentle | short | no s, resonance | -0.04 [-0.07, -0.01] | 95 % | +0.08 [+0.02, +0.14] | 89 % | 1 % | too few | no |
| 3.4 gentle | short | no s, resonance, brightness | -0.04 [-0.12, -0.01] | 86 % | +0.07 [+0.00, +0.18] | 72 % | 1 % | too few | no |
| 3.4 gentle | short | pitch only | -0.07 [-0.14, +0.00] | 85 % | +0.03 [+0.00, +0.17] | 72 % | 1 % | too few | no |
| 3.9 link | long | all | -1.21 [-1.37, -1.15] | 2 % | -0.35 [-0.44, -0.21] | 67 % | 35 % | too few | no |
| 3.9 link | long | no s | -0.50 [-0.59, -0.40] | 52 % | -0.02 [-0.12, +0.00] | 93 % | 5 % | too few | no |
| 3.9 link | long | no s, resonance | -0.39 [-0.50, -0.33] | 62 % | +0.02 [-0.00, +0.08] | 91 % | 4 % | too few | no |
| 3.9 link | long | no s, resonance, brightness | -0.08 [-0.14, -0.01] | 87 % | +0.00 [-0.03, +0.21] | 71 % | 1 % | too few | no |
| 3.9 link | long | pitch only | -0.05 [-0.11, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 71 % | 1 % | too few | no |
| 3.9 link | short | all | -1.19 [-1.35, -1.04] | 2 % | -0.35 [-0.41, -0.18] | 75 % | 32 % | too few | no |
| 3.9 link | short | no s | -0.46 [-0.59, -0.38] | 53 % | -0.01 [-0.09, +0.00] | 93 % | 5 % | too few | no |
| 3.9 link | short | no s, resonance | -0.41 [-0.52, -0.32] | 60 % | +0.05 [+0.00, +0.09] | 86 % | 8 % | too few | no |
| 3.9 link | short | no s, resonance, brightness | -0.06 [-0.13, +0.00] | 86 % | +0.03 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 3.9 link | short | pitch only | -0.05 [-0.14, -0.00] | 86 % | +0.03 [+0.00, +0.17] | 72 % | 1 % | too few | no |
| 3.9 gentle | long | all | -0.19 [-0.28, -0.13] | 92 % | -0.09 [-0.11, -0.07] | 97 % | 0 % | too few | no |
| 3.9 gentle | long | no s | -0.09 [-0.11, -0.06] | 99 % | +0.00 [-0.02, +0.04] | 93 % | 0 % | too few | no |
| 3.9 gentle | long | no s, resonance | -0.03 [-0.05, -0.00] | 97 % | +0.08 [+0.00, +0.12] | 91 % | 0 % | too few | no |
| 3.9 gentle | long | no s, resonance, brightness | -0.05 [-0.11, +0.00] | 89 % | +0.00 [-0.02, +0.21] | 72 % | 1 % | too few | no |
| 3.9 gentle | long | pitch only | -0.05 [-0.10, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 72 % | 1 % | too few | no |
| 3.9 gentle | short | all | -0.21 [-0.28, -0.15] | 90 % | -0.07 [-0.11, -0.03] | 95 % | 1 % | too few | no |
| 3.9 gentle | short | no s | -0.08 [-0.10, -0.06] | 99 % | +0.00 [-0.03, +0.08] | 95 % | 0 % | too few | no |
| 3.9 gentle | short | no s, resonance | -0.02 [-0.05, +0.00] | 97 % | +0.08 [+0.04, +0.13] | 86 % | 0 % | too few | no |
| 3.9 gentle | short | no s, resonance, brightness | -0.06 [-0.11, -0.01] | 86 % | +0.05 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 3.9 gentle | short | pitch only | -0.07 [-0.14, -0.00] | 85 % | +0.03 [+0.00, +0.18] | 72 % | 1 % | too few | no |
| 4.7 steep | long | all | -0.46 [-0.49, -0.40] | 65 % | -0.05 [-0.11, -0.02] | 100 % | 2 % | too few | no |
| 4.7 steep | long | no s | -0.18 [-0.24, -0.13] | 88 % | +0.00 [-0.02, +0.05] | 92 % | 1 % | too few | no |
| 4.7 steep | long | no s, resonance | -0.17 [-0.22, -0.13] | 80 % | +0.05 [-0.00, +0.11] | 90 % | 1 % | too few | no |
| 4.7 steep | long | no s, resonance, brightness | -0.07 [-0.14, +0.00] | 86 % | +0.00 [-0.02, +0.21] | 71 % | 1 % | too few | no |
| 4.7 steep | long | pitch only | -0.05 [-0.11, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 72 % | 1 % | too few | no |
| 4.7 steep | short | all | -0.44 [-0.50, -0.40] | 64 % | -0.04 [-0.09, -0.02] | 97 % | 1 % | too few | no |
| 4.7 steep | short | no s | -0.18 [-0.21, -0.15] | 89 % | +0.04 [-0.01, +0.09] | 88 % | 1 % | too few | no |
| 4.7 steep | short | no s, resonance | -0.18 [-0.20, -0.15] | 83 % | +0.06 [+0.02, +0.11] | 88 % | 1 % | too few | no |
| 4.7 steep | short | no s, resonance, brightness | -0.05 [-0.13, -0.01] | 85 % | +0.04 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 4.7 steep | short | pitch only | -0.05 [-0.14, -0.00] | 86 % | +0.03 [+0.00, +0.17] | 72 % | 1 % | too few | no |
| 5.5 steep | long | all | -0.12 [-0.14, -0.10] | 97 % | -0.00 [-0.02, +0.00] | 100 % | 0 % | too few | no |
| 5.5 steep | long | no s | -0.04 [-0.05, -0.01] | 98 % | +0.02 [+0.00, +0.07] | 95 % | 0 % | too few | too few |
| 5.5 steep | long | no s, resonance | -0.04 [-0.07, -0.01] | 97 % | +0.07 [+0.00, +0.12] | 91 % | 0 % | too few | no |
| 5.5 steep | long | no s, resonance, brightness | -0.06 [-0.10, +0.00] | 88 % | +0.00 [-0.02, +0.21] | 72 % | 1 % | too few | no |
| 5.5 steep | long | pitch only | -0.05 [-0.11, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 72 % | 1 % | too few | no |
| 5.5 steep | short | all | -0.14 [-0.16, -0.11] | 96 % | +0.00 [-0.01, +0.00] | 100 % | 0 % | too few | no |
| 5.5 steep | short | no s | -0.04 [-0.07, -0.03] | 98 % | +0.02 [+0.00, +0.10] | 95 % | 0 % | too few | no |
| 5.5 steep | short | no s, resonance | -0.05 [-0.08, -0.02] | 96 % | +0.09 [+0.03, +0.13] | 93 % | 0 % | too few | no |
| 5.5 steep | short | no s, resonance, brightness | -0.05 [-0.12, -0.00] | 87 % | +0.04 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 5.5 steep | short | pitch only | -0.06 [-0.16, -0.00] | 86 % | +0.03 [+0.00, +0.18] | 72 % | 1 % | too few | no |
| 5.5 gentle | long | all | -0.03 [-0.04, -0.02] | 100 % | -0.01 [-0.03, -0.01] | 100 % | 0 % | too few | too few |
| 5.5 gentle | long | no s | -0.03 [-0.04, -0.02] | 100 % | +0.02 [+0.00, +0.07] | 93 % | 0 % | too few | no |
| 5.5 gentle | long | no s, resonance | +0.00 [-0.02, +0.00] | 97 % | +0.07 [+0.00, +0.12] | 91 % | 0 % | too few | no |
| 5.5 gentle | long | no s, resonance, brightness | -0.04 [-0.09, +0.00] | 88 % | +0.00 [-0.01, +0.21] | 72 % | 1 % | too few | no |
| 5.5 gentle | long | pitch only | -0.05 [-0.11, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 72 % | 1 % | too few | no |
| 5.5 gentle | short | all | -0.03 [-0.04, -0.02] | 99 % | -0.01 [-0.02, -0.00] | 98 % | 0 % | too few | too few |
| 5.5 gentle | short | no s | -0.03 [-0.04, -0.02] | 100 % | +0.02 [-0.00, +0.09] | 93 % | 0 % | too few | no |
| 5.5 gentle | short | no s, resonance | +0.00 [-0.04, +0.01] | 98 % | +0.10 [+0.05, +0.13] | 90 % | 0 % | too few | no |
| 5.5 gentle | short | no s, resonance, brightness | -0.06 [-0.11, -0.00] | 87 % | +0.03 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 5.5 gentle | short | pitch only | -0.06 [-0.15, -0.00] | 86 % | +0.03 [+0.00, +0.18] | 72 % | 1 % | too few | no |
| 7 steep | long | all | +0.00 [-0.00, +0.00] | 100 % | +0.00 [-0.00, +0.00] | 100 % | 0 % | too few | too few |
| 7 steep | long | no s | -0.02 [-0.03, -0.00] | 100 % | +0.02 [+0.00, +0.07] | 91 % | 0 % | too few | no |
| 7 steep | long | no s, resonance | +0.00 [-0.01, +0.01] | 98 % | +0.06 [+0.00, +0.11] | 91 % | 0 % | too few | no |
| 7 steep | long | no s, resonance, brightness | -0.05 [-0.10, +0.00] | 88 % | +0.00 [-0.02, +0.21] | 72 % | 1 % | too few | no |
| 7 steep | long | pitch only | -0.05 [-0.10, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 74 % | 1 % | too few | no |
| 7 steep | short | all | +0.00 [-0.00, +0.00] | 100 % | +0.00 [-0.00, +0.00] | 100 % | 0 % | too few | too few |
| 7 steep | short | no s | -0.02 [-0.03, -0.01] | 100 % | +0.03 [+0.00, +0.10] | 93 % | 0 % | too few | no |
| 7 steep | short | no s, resonance | +0.00 [-0.01, +0.00] | 99 % | +0.10 [+0.05, +0.14] | 91 % | 0 % | too few | no |
| 7 steep | short | no s, resonance, brightness | -0.05 [-0.12, -0.00] | 86 % | +0.04 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 7 steep | short | pitch only | -0.06 [-0.16, -0.00] | 86 % | +0.03 [+0.00, +0.18] | 72 % | 1 % | too few | no |
| 7 gentle | long | all | -0.00 [-0.01, -0.00] | 100 % | -0.00 [-0.00, -0.00] | 100 % | 0 % | too few | too few |
| 7 gentle | long | no s | -0.02 [-0.03, -0.02] | 100 % | +0.02 [+0.00, +0.08] | 91 % | 0 % | too few | no |
| 7 gentle | long | no s, resonance | +0.00 [-0.01, +0.00] | 98 % | +0.06 [+0.00, +0.13] | 91 % | 0 % | too few | no |
| 7 gentle | long | no s, resonance, brightness | -0.04 [-0.10, +0.00] | 88 % | +0.00 [-0.02, +0.21] | 72 % | 1 % | too few | no |
| 7 gentle | long | pitch only | -0.05 [-0.11, +0.00] | 88 % | +0.00 [-0.03, +0.19] | 74 % | 1 % | too few | no |
| 7 gentle | short | all | -0.01 [-0.01, -0.00] | 100 % | -0.00 [-0.00, +0.00] | 100 % | 0 % | too few | too few |
| 7 gentle | short | no s | -0.02 [-0.03, -0.01] | 100 % | +0.02 [+0.00, +0.09] | 93 % | 0 % | too few | no |
| 7 gentle | short | no s, resonance | +0.00 [-0.02, +0.00] | 99 % | +0.10 [+0.03, +0.13] | 90 % | 0 % | too few | no |
| 7 gentle | short | no s, resonance, brightness | -0.05 [-0.11, -0.00] | 87 % | +0.03 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 7 gentle | short | pitch only | -0.06 [-0.16, -0.00] | 86 % | +0.03 [+0.00, +0.18] | 72 % | 1 % | too few | no |
| 8 bluetooth | long | all | +0.00 [-0.00, +0.00] | 100 % | +0.00 [+0.00, +0.01] | 100 % | 0 % | too few | too few |
| 8 bluetooth | long | no s | -0.02 [-0.03, -0.00] | 100 % | +0.03 [+0.00, +0.07] | 92 % | 0 % | too few | no |
| 8 bluetooth | long | no s, resonance | +0.00 [-0.02, +0.01] | 98 % | +0.04 [+0.00, +0.09] | 90 % | 0 % | too few | no |
| 8 bluetooth | long | no s, resonance, brightness | -0.06 [-0.11, +0.00] | 88 % | +0.00 [-0.02, +0.21] | 71 % | 1 % | too few | no |
| 8 bluetooth | long | pitch only | -0.05 [-0.11, +0.00] | 88 % | +0.00 [-0.03, +0.20] | 71 % | 1 % | too few | no |
| 8 bluetooth | short | all | +0.00 [-0.01, +0.00] | 100 % | +0.00 [-0.00, +0.01] | 100 % | 0 % | too few | too few |
| 8 bluetooth | short | no s | -0.01 [-0.02, +0.00] | 100 % | +0.04 [+0.00, +0.08] | 93 % | 0 % | too few | no |
| 8 bluetooth | short | no s, resonance | +0.00 [-0.02, +0.00] | 98 % | +0.06 [+0.02, +0.11] | 90 % | 0 % | too few | no |
| 8 bluetooth | short | no s, resonance, brightness | -0.04 [-0.11, +0.00] | 87 % | +0.04 [+0.00, +0.17] | 71 % | 1 % | too few | no |
| 8 bluetooth | short | pitch only | -0.05 [-0.15, +0.00] | 86 % | +0.03 [+0.00, +0.18] | 72 % | 1 % | too few | no |

## Each measurement against its own noise band

Median push, female / male, in noise bands; bold: fails the rule.

| Version | Length | f0_med | f0_p90 | f0_sd | ln_s | f2n | ln_speak | vdisp |
|---|---|---|---|---|---|---|---|---|
| 3.4 phone | long | **+0.09 / +0.36** | **+0.36 / +2.21** | **+0.49 / +1.81** | **-1.07 / -0.43** | **-1.04 / -0.15** | **-3.06 / -1.52** | **-0.65 / -0.29** |
| 3.4 phone | short | **+0.09 / +0.35** | **+0.31 / +2.35** | **+0.40 / +1.91** | **-1.11 / -0.56** | **-1.20 / -0.19** | **-3.09 / -1.43** | **-0.61 / -0.33** |
| 3.4 gentle | long | +0.00 / -0.00 | +0.00 / -0.00 | +0.00 / -0.00 | **-0.34 / -0.35** | -0.06 / +0.01 | **-1.39 / -0.40** | -0.04 / +0.00 |
| 3.4 gentle | short | -0.00 / -0.00 | +0.00 / -0.00 | +0.00 / -0.00 | **-0.36 / -0.36** | -0.13 / +0.01 | **-1.42 / -0.28** | -0.02 / +0.01 |
| 3.9 link | long | +0.00 / -0.00 | +0.00 / -0.00 | +0.00 / -0.00 | **-0.99 / -0.52** | **-0.81 / -0.06** | **-2.82 / -1.09** | **-0.28 / -0.05** |
| 3.9 link | short | +0.00 / -0.00 | +0.00 / -0.00 | +0.00 / -0.00 | **-1.01 / -0.48** | **-0.80 / -0.11** | **-2.86 / -0.98** | **-0.24 / -0.00** |
| 3.9 gentle | long | +0.00 / -0.00 | -0.00 / -0.00 | +0.00 / -0.00 | **-0.22 / -0.20** | -0.03 / -0.01 | **-0.99 / -0.24** | -0.01 / +0.01 |
| 3.9 gentle | short | +0.00 / -0.00 | +0.00 / -0.00 | +0.00 / -0.00 | **-0.23 / -0.24** | -0.07 / +0.00 | **-1.02 / -0.25** | -0.02 / -0.01 |
| 4.7 steep | long | -0.00 / +0.00 | -0.00 / +0.00 | -0.00 / +0.00 | **-0.24 / -0.06** | **-0.32 / -0.01** | **-1.51 / -0.15** | -0.15 / -0.02 |
| 4.7 steep | short | -0.00 / +0.00 | -0.00 / -0.00 | +0.00 / -0.00 | **-0.23 / -0.06** | **-0.35 / -0.06** | **-1.53 / -0.11** | -0.12 / +0.01 |
| 5.5 steep | long | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / +0.00 | -0.02 / -0.01 | -0.05 / +0.00 | **-0.79 / -0.02** | -0.03 / +0.01 |
| 5.5 steep | short | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | -0.02 / +0.00 | -0.10 / -0.00 | **-0.81 / -0.00** | -0.03 / +0.00 |
| 5.5 gentle | long | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | -0.04 / -0.04 | -0.01 / -0.00 | **-0.25 / -0.05** | -0.01 / -0.00 |
| 5.5 gentle | short | -0.00 / -0.00 | -0.00 / -0.00 | +0.00 / -0.00 | -0.04 / -0.03 | -0.01 / -0.00 | **-0.22 / -0.02** | -0.01 / -0.00 |
| 7 steep | long | -0.00 / +0.00 | -0.00 / +0.00 | -0.00 / -0.00 | -0.00 / -0.00 | +0.00 / +0.00 | -0.00 / -0.00 | -0.00 / -0.00 |
| 7 steep | short | +0.00 / +0.00 | -0.00 / +0.00 | -0.00 / +0.00 | +0.00 / +0.00 | -0.00 / -0.00 | -0.00 / -0.00 | +0.00 / -0.00 |
| 7 gentle | long | +0.00 / +0.00 | -0.00 / -0.00 | -0.00 / -0.00 | -0.01 / -0.00 | -0.00 / -0.00 | -0.04 / -0.00 | -0.00 / -0.00 |
| 7 gentle | short | -0.00 / +0.00 | -0.00 / +0.00 | -0.00 / -0.00 | -0.01 / -0.00 | -0.00 / -0.00 | -0.02 / -0.00 | -0.00 / -0.00 |
| 8 bluetooth | long | -0.00 / +0.00 | -0.00 / +0.00 | -0.00 / -0.00 | -0.00 / +0.02 | +0.01 / +0.01 | -0.00 / -0.00 | -0.01 / +0.00 |
| 8 bluetooth | short | -0.00 / +0.00 | -0.00 / -0.00 | +0.00 / +0.00 | +0.00 / +0.03 | -0.01 / +0.00 | -0.00 / -0.00 | -0.00 / +0.04 |

## The rule

| The app finds a band end | Left out | Measurements that fail |
|---|---|---|
| under 5 kHz | no estimate | f0_med, f0_p90, f0_sd, f2n, ln_s, ln_speak, vdisp |
| 5 to 8 kHz | no estimate | ln_speak |

## What the app's check finds, and the result under the rule

| Version | Length | Under 5 kHz | 5 to 8 kHz | Nothing | Could not check | Female: median shift | Male: median shift | Changes side | No estimate |
|---|---|---|---|---|---|---|---|---|---|
| full | long | 0 % | 0 % | 90 % | 10 % | +0.00 [+0.00, +0.00] | +0.00 [+0.00, +0.00] | 0 % | 0 % |
| full | short | 0 % | 0 % | 83 % | 17 % | +0.00 [+0.00, +0.00] | +0.00 [+0.00, +0.00] | 0 % | 0 % |
| 3.4 phone | long | 90 % | 0 % | 0 % | 10 % | – | – | 67 % | 98 % |
| 3.4 phone | short | 81 % | 0 % | 0 % | 19 % | – | – | 71 % | 96 % |
| 3.4 gentle | long | 4 % | 1 % | 86 % | 9 % | -0.33 [-0.45, -0.25] | -0.15 [-0.16, -0.12] | 3 % | 17 % |
| 3.4 gentle | short | 4 % | 0 % | 80 % | 16 % | -0.34 [-0.40, -0.23] | -0.11 [-0.15, -0.07] | 3 % | 16 % |
| 3.9 link | long | 91 % | 0 % | 0 % | 9 % | – | – | 31 % | 92 % |
| 3.9 link | short | 84 % | 0 % | 0 % | 16 % | – | – | 20 % | 88 % |
| 3.9 gentle | long | 2 % | 1 % | 89 % | 8 % | -0.19 [-0.28, -0.13] | -0.09 [-0.12, -0.07] | 0 % | 6 % |
| 3.9 gentle | short | 2 % | 0 % | 82 % | 16 % | -0.21 [-0.29, -0.15] | -0.08 [-0.11, -0.04] | 1 % | 6 % |
| 4.7 steep | long | 90 % | 0 % | 0 % | 10 % | – | – | 0 % | 91 % |
| 4.7 steep | short | 83 % | 0 % | 0 % | 17 % | – | – | 4 % | 84 % |
| 5.5 steep | long | 0 % | 46 % | 45 % | 9 % | -0.10 [-0.14, -0.10] | -0.02 [-0.03, +0.00] | 0 % | 46 % |
| 5.5 steep | short | 0 % | 42 % | 42 % | 16 % | -0.14 [-0.17, -0.11] | -0.01 [-0.02, +0.00] | 0 % | 42 % |
| 5.5 gentle | long | 0 % | 0 % | 90 % | 10 % | -0.03 [-0.04, -0.02] | -0.01 [-0.03, -0.01] | 0 % | 0 % |
| 5.5 gentle | short | 0 % | 0 % | 84 % | 16 % | -0.03 [-0.04, -0.02] | -0.01 [-0.02, -0.00] | 0 % | 1 % |
| 7 steep | long | 0 % | 0 % | 91 % | 9 % | +0.00 [-0.00, +0.00] | +0.00 [-0.00, +0.00] | 0 % | 0 % |
| 7 steep | short | 0 % | 0 % | 84 % | 16 % | +0.00 [-0.00, +0.00] | +0.00 [-0.00, +0.00] | 0 % | 1 % |
| 7 gentle | long | 0 % | 0 % | 91 % | 9 % | -0.00 [-0.01, -0.00] | -0.00 [-0.00, -0.00] | 0 % | 0 % |
| 7 gentle | short | 0 % | 0 % | 83 % | 17 % | -0.01 [-0.01, -0.00] | -0.00 [-0.00, +0.00] | 0 % | 0 % |
| 8 bluetooth | long | 0 % | 0 % | 92 % | 8 % | +0.00 [-0.00, +0.00] | +0.00 [+0.00, +0.01] | 0 % | 0 % |
| 8 bluetooth | short | 0 % | 0 % | 85 % | 15 % | +0.00 [-0.01, +0.00] | +0.00 [-0.00, +0.01] | 0 % | 0 % |

## The shown range

| Band end | Left out | Length | Factor | Holds, other half |
|---|---|---|---|---|
| under 5 kHz | all | long | 2.80 | 90 % |
| under 5 kHz | all | short | 2.60 | 90 % |
| under 5 kHz | no s | long | 2.05 | 88 % |
| under 5 kHz | no s | short | 2.00 | 90 % |
| under 5 kHz | no s, resonance | long | 1.85 | 88 % |
| under 5 kHz | no s, resonance | short | 1.85 | 88 % |
| under 5 kHz | no s, resonance, brightness | long | 1.35 | 91 % |
| under 5 kHz | no s, resonance, brightness | short | 1.45 | 91 % |
| under 5 kHz | pitch only | long | 1.40 | 88 % |
| under 5 kHz | pitch only | short | 1.40 | 89 % |
| 5 to 8 kHz | all | long | 1.00 | 99 % |
| 5 to 8 kHz | all | short | 1.00 | 98 % |
| 5 to 8 kHz | no s | long | 1.00 | 99 % |
| 5 to 8 kHz | no s | short | 1.00 | 99 % |
| 5 to 8 kHz | no s, resonance | long | 1.00 | 99 % |
| 5 to 8 kHz | no s, resonance | short | 1.00 | 99 % |
| 5 to 8 kHz | no s, resonance, brightness | long | 1.20 | 93 % |
| 5 to 8 kHz | no s, resonance, brightness | short | 1.30 | 94 % |
| 5 to 8 kHz | pitch only | long | 1.20 | 91 % |
| 5 to 8 kHz | pitch only | short | 1.30 | 92 % |
