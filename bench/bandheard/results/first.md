## Takes

| Length | Corpus | Female | Male |
|---|---|---|---|
| long | librispeech | 70 | 70 |
| long | vctk | 30 | 20 |
| long | commonvoice | 100 | 350 |
| short | librispeech | 70 | 70 |
| short | vctk | 30 | 20 |
| short | commonvoice | 110 | 330 |

Left out: full-band take not accepted: 50; full-band take less certain: 20; own band under 7.5 kHz: 50; versions with an error: under 10.

## Shift against the same take at full band

| Version | Length | Left out | Female: median shift | Female: inside | Male: median shift | Male: inside | Changes side | Mixed voices: inside | Passes |
|---|---|---|---|---|---|---|---|---|---|
| full | long | all | +0.00 [+0.00, +0.00] | 96 to 100 % | +0.00 [+0.00, +0.00] | 98 to 100 % | 0 to 1 % | 92 to 100 % | too few |
| full | long | no s | -0.02 [-0.02, -0.01] | 96 to 100 % | -0.00 [-0.01, +0.00] | 97 to 99 % | 0 to 1 % | 90 to 98 % | too few |
| full | long | no s, resonance | -0.01 [-0.03, +0.00] | 96 to 100 % | -0.00 [-0.02, +0.00] | 95 % | 0 to 1 % | 89 to 97 % | too few |
| full | long | no s, resonance, brightness | -0.04 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 34 % | too few |
| full | long | pitch only | -0.03 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 85 % | 0 to 2 % | 32 % | too few |
| full | short | all | +0.00 [+0.00, +0.00] | 96 to 100 % | +0.00 [+0.00, +0.00] | 98 to 100 % | 0 to 1 % | 93 to 100 % | too few |
| full | short | no s | -0.02 [-0.02, -0.01] | 96 to 100 % | -0.00 [-0.01, +0.00] | 97 % | 0 to 1 % | 91 to 98 % | too few |
| full | short | no s, resonance | +0.00 [-0.02, +0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 94 % | 0 to 1 % | 88 % | too few |
| full | short | no s, resonance, brightness | -0.01 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 83 % | 0 to 2 % | 37 % | too few |
| full | short | pitch only | -0.03 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 83 % | 0 to 2 % | 35 % | too few |
| 3.4 phone | long | all | -1.64 [-1.78, -1.54] | 0 to 22 % | -0.70 [-0.81, -0.61] | 29 % | 30 to 39 % | too few | too few |
| 3.4 phone | long | no s | -1.21 [-1.49, -0.98] | 13 to 20 % | -0.67 [-0.81, -0.40] | 40 % | 27 % | too few | too few |
| 3.4 phone | long | no s, resonance | -1.27 [-1.51, -0.98] | 15 to 22 % | -0.67 [-0.80, -0.41] | 40 % | 26 % | 6 to 24 % | too few |
| 3.4 phone | long | no s, resonance, brightness | -0.55 [-0.82, -0.37] | 46 % | -0.56 [-0.79, -0.32] | 39 % | 20 % | 10 to 26 % | too few |
| 3.4 phone | long | pitch only | -0.65 [-0.88, -0.42] | 43 % | -0.50 [-0.80, -0.31] | 42 % | 23 % | 23 % | too few |
| 3.4 phone | short | all | -1.53 [-1.67, -1.49] | 0 to 27 % | -0.64 [-0.80, -0.55] | 34 % | 22 to 32 % | too few | too few |
| 3.4 phone | short | no s | -1.22 [-1.45, -0.98] | 13 to 20 % | -0.64 [-0.87, -0.48] | 41 % | 26 % | 6 to 23 % | too few |
| 3.4 phone | short | no s, resonance | -1.05 [-1.26, -0.84] | 24 % | -0.64 [-0.82, -0.40] | 41 % | 21 % | 28 % | too few |
| 3.4 phone | short | no s, resonance, brightness | -0.39 [-0.71, -0.24] | 48 % | -0.42 [-0.74, -0.23] | 39 % | 17 % | 10 to 24 % | too few |
| 3.4 phone | short | pitch only | -0.54 [-0.78, -0.32] | 45 % | -0.49 [-0.75, -0.27] | 37 % | 19 % | 10 to 22 % | too few |
| 3.4 gentle | long | all | -0.29 [-0.35, -0.25] | 80 % | -0.14 [-0.16, -0.12] | 97 % | 1 to 2 % | 87 to 95 % | too few |
| 3.4 gentle | long | no s | -0.13 [-0.16, -0.12] | 95 to 99 % | -0.06 [-0.07, -0.03] | 98 to 100 % | 0 to 1 % | 91 to 99 % | too few |
| 3.4 gentle | long | no s, resonance | -0.09 [-0.10, -0.06] | 94 to 98 % | +0.00 [-0.01, +0.00] | 95 % | 0 to 1 % | 87 % | too few |
| 3.4 gentle | long | no s, resonance, brightness | -0.04 [-0.08, +0.00] | 85 % | +0.01 [+0.00, +0.03] | 84 % | 0 to 2 % | 33 % | too few |
| 3.4 gentle | long | pitch only | -0.04 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 33 % | too few |
| 3.4 gentle | short | all | -0.32 [-0.36, -0.29] | 83 % | -0.13 [-0.15, -0.11] | 93 % | 0 to 2 % | 88 % | too few |
| 3.4 gentle | short | no s | -0.14 [-0.16, -0.11] | 94 to 98 % | -0.05 [-0.07, -0.03] | 96 to 98 % | 0 to 1 % | 90 to 98 % | too few |
| 3.4 gentle | short | no s, resonance | -0.07 [-0.10, -0.04] | 94 to 98 % | +0.00 [-0.02, +0.00] | 93 % | 0 to 1 % | 85 % | too few |
| 3.4 gentle | short | no s, resonance, brightness | -0.01 [-0.09, +0.00] | 82 % | +0.00 [+0.00, +0.05] | 81 % | 0 to 1 % | 34 % | too few |
| 3.4 gentle | short | pitch only | -0.02 [-0.11, +0.00] | 82 % | +0.00 [+0.00, +0.04] | 82 % | 0 to 2 % | 34 % | too few |
| 3.9 link | long | all | -1.27 [-1.35, -1.18] | 0 to 8 % | -0.42 [-0.45, -0.39] | 58 % | 16 % | 38 % | too few |
| 3.9 link | long | no s | -0.60 [-0.67, -0.53] | 44 % | -0.11 [-0.13, -0.09] | 94 % | 2 to 3 % | 79 to 88 % | too few |
| 3.9 link | long | no s, resonance | -0.52 [-0.58, -0.47] | 52 % | -0.03 [-0.05, -0.02] | 94 % | 3 % | 74 % | too few |
| 3.9 link | long | no s, resonance, brightness | -0.04 [-0.09, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 31 % | too few |
| 3.9 link | long | pitch only | -0.04 [-0.09, -0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 32 % | too few |
| 3.9 link | short | all | -1.20 [-1.28, -1.14] | 0 to 8 % | -0.41 [-0.45, -0.37] | 60 % | 16 % | 41 % | too few |
| 3.9 link | short | no s | -0.60 [-0.66, -0.53] | 43 % | -0.11 [-0.13, -0.08] | 96 % | 2 to 4 % | 75 % | too few |
| 3.9 link | short | no s, resonance | -0.49 [-0.59, -0.42] | 52 % | -0.03 [-0.06, -0.01] | 91 % | 2 to 3 % | 69 % | too few |
| 3.9 link | short | no s, resonance, brightness | -0.02 [-0.09, +0.01] | 81 % | +0.00 [+0.00, +0.04] | 81 % | 0 to 2 % | 31 % | too few |
| 3.9 link | short | pitch only | -0.02 [-0.11, +0.00] | 83 % | +0.00 [+0.00, +0.04] | 81 % | 0 to 2 % | 33 % | too few |
| 3.9 gentle | long | all | -0.18 [-0.21, -0.15] | 91 % | -0.09 [-0.11, -0.08] | 98 to 100 % | 0 to 1 % | 91 to 99 % | too few |
| 3.9 gentle | long | no s | -0.08 [-0.10, -0.07] | 96 to 100 % | -0.03 [-0.05, -0.01] | 97 to 99 % | 0 to 1 % | 91 to 99 % | too few |
| 3.9 gentle | long | no s, resonance | -0.04 [-0.07, -0.00] | 95 to 100 % | +0.00 [-0.00, +0.00] | 94 % | 0 to 1 % | 89 to 97 % | too few |
| 3.9 gentle | long | no s, resonance, brightness | -0.03 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.04] | 84 % | 0 to 2 % | 35 % | too few |
| 3.9 gentle | long | pitch only | -0.03 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 85 % | 0 to 2 % | 33 % | too few |
| 3.9 gentle | short | all | -0.18 [-0.22, -0.14] | 91 to 96 % | -0.09 [-0.10, -0.07] | 97 % | 0 to 1 % | 92 to 99 % | too few |
| 3.9 gentle | short | no s | -0.09 [-0.10, -0.07] | 96 to 100 % | -0.03 [-0.05, -0.02] | 96 % | 0 to 1 % | 91 to 98 % | too few |
| 3.9 gentle | short | no s, resonance | -0.01 [-0.04, +0.00] | 94 % | +0.00 [-0.02, +0.00] | 91 % | 0 to 1 % | 80 % | too few |
| 3.9 gentle | short | no s, resonance, brightness | -0.02 [-0.09, +0.00] | 83 % | +0.00 [+0.00, +0.05] | 81 % | 0 to 2 % | 34 % | too few |
| 3.9 gentle | short | pitch only | -0.03 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.04] | 82 % | 0 to 2 % | 33 % | too few |
| 4.7 steep | long | all | -0.48 [-0.52, -0.44] | 63 % | -0.11 [-0.13, -0.09] | 97 % | 0 to 2 % | 81 to 90 % | too few |
| 4.7 steep | long | no s | -0.23 [-0.25, -0.19] | 90 % | -0.03 [-0.04, -0.01] | 97 % | 0 to 2 % | 89 to 97 % | too few |
| 4.7 steep | long | no s, resonance | -0.25 [-0.32, -0.20] | 80 % | -0.00 [-0.02, +0.00] | 94 % | 0 to 2 % | 85 % | too few |
| 4.7 steep | long | no s, resonance, brightness | -0.04 [-0.09, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 34 % | too few |
| 4.7 steep | long | pitch only | -0.03 [-0.09, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 85 % | 0 to 2 % | 33 % | too few |
| 4.7 steep | short | all | -0.46 [-0.51, -0.40] | 61 % | -0.11 [-0.13, -0.09] | 97 % | 0 to 2 % | 83 % | too few |
| 4.7 steep | short | no s | -0.20 [-0.24, -0.17] | 91 % | -0.02 [-0.04, +0.00] | 95 % | 0 to 1 % | 89 % | too few |
| 4.7 steep | short | no s, resonance | -0.21 [-0.28, -0.18] | 81 % | -0.01 [-0.03, +0.00] | 91 % | 0 to 2 % | 80 % | too few |
| 4.7 steep | short | no s, resonance, brightness | -0.02 [-0.08, +0.01] | 82 % | +0.00 [+0.00, +0.04] | 81 % | 0 to 2 % | 34 % | too few |
| 4.7 steep | short | pitch only | -0.02 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 82 % | 0 to 2 % | 34 % | too few |
| 5.5 steep | long | all | -0.12 [-0.15, -0.11] | 96 to 100 % | -0.01 [-0.02, -0.00] | 98 to 100 % | 0 to 1 % | 92 to 100 % | too few |
| 5.5 steep | long | no s | -0.05 [-0.08, -0.04] | 96 to 100 % | -0.00 [-0.01, +0.00] | 96 % | 0 to 1 % | 90 to 98 % | too few |
| 5.5 steep | long | no s, resonance | -0.06 [-0.08, -0.04] | 96 to 100 % | +0.00 [-0.00, +0.00] | 94 % | 0 to 1 % | 88 % | too few |
| 5.5 steep | long | no s, resonance, brightness | -0.04 [-0.09, +0.00] | 84 % | +0.01 [+0.00, +0.04] | 84 % | 0 to 2 % | 34 % | too few |
| 5.5 steep | long | pitch only | -0.04 [-0.09, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 32 % | too few |
| 5.5 steep | short | all | -0.14 [-0.15, -0.11] | 94 % | -0.01 [-0.02, -0.00] | 98 to 100 % | 0 to 1 % | 93 to 100 % | too few |
| 5.5 steep | short | no s | -0.05 [-0.06, -0.04] | 96 to 100 % | +0.00 [-0.02, +0.00] | 95 % | 0 to 1 % | 90 to 98 % | too few |
| 5.5 steep | short | no s, resonance | -0.06 [-0.09, -0.03] | 92 % | +0.00 [-0.01, +0.00] | 92 % | 0 to 1 % | 82 % | too few |
| 5.5 steep | short | no s, resonance, brightness | -0.01 [-0.09, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 82 % | 0 to 2 % | 36 % | too few |
| 5.5 steep | short | pitch only | -0.02 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 82 % | 0 to 2 % | 35 % | too few |
| 5.5 gentle | long | all | -0.03 [-0.04, -0.02] | 96 to 100 % | -0.02 [-0.03, -0.02] | 98 to 100 % | 0 to 1 % | 92 to 100 % | too few |
| 5.5 gentle | long | no s | -0.03 [-0.04, -0.02] | 96 to 100 % | -0.01 [-0.02, +0.00] | 97 % | 0 to 1 % | 90 to 98 % | too few |
| 5.5 gentle | long | no s, resonance | -0.01 [-0.03, +0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 95 % | 0 to 1 % | 89 to 97 % | too few |
| 5.5 gentle | long | no s, resonance, brightness | -0.04 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.04] | 84 % | 0 to 2 % | 33 % | too few |
| 5.5 gentle | long | pitch only | -0.03 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 85 % | 0 to 2 % | 32 % | too few |
| 5.5 gentle | short | all | -0.03 [-0.04, -0.02] | 96 to 100 % | -0.01 [-0.02, -0.01] | 98 to 100 % | 0 to 1 % | 93 to 100 % | too few |
| 5.5 gentle | short | no s | -0.03 [-0.03, -0.02] | 96 to 100 % | -0.01 [-0.03, +0.00] | 97 % | 0 to 1 % | 91 to 98 % | too few |
| 5.5 gentle | short | no s, resonance | -0.00 [-0.03, +0.00] | 95 to 100 % | +0.00 [-0.01, +0.00] | 94 % | 0 to 1 % | 87 % | too few |
| 5.5 gentle | short | no s, resonance, brightness | -0.01 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 82 % | 0 to 2 % | 37 % | too few |
| 5.5 gentle | short | pitch only | -0.03 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 82 % | 0 to 2 % | 35 % | too few |
| 7 steep | long | all | +0.00 [+0.00, +0.00] | 96 to 100 % | +0.00 [-0.00, +0.00] | 98 to 100 % | 0 to 1 % | 92 to 100 % | too few |
| 7 steep | long | no s | -0.01 [-0.02, -0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 97 to 99 % | 0 to 1 % | 90 to 98 % | too few |
| 7 steep | long | no s, resonance | -0.01 [-0.04, +0.00] | 96 to 100 % | +0.00 [-0.02, +0.00] | 94 % | 0 to 1 % | 89 to 97 % | too few |
| 7 steep | long | no s, resonance, brightness | -0.04 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 33 % | too few |
| 7 steep | long | pitch only | -0.03 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 85 % | 0 to 2 % | 32 % | too few |
| 7 steep | short | all | -0.00 [-0.00, +0.00] | 96 to 100 % | +0.00 [+0.00, +0.00] | 98 to 100 % | 0 to 1 % | 93 to 100 % | too few |
| 7 steep | short | no s | -0.02 [-0.03, -0.01] | 96 to 100 % | -0.00 [-0.02, +0.00] | 96 % | 0 to 1 % | 91 to 98 % | too few |
| 7 steep | short | no s, resonance | +0.00 [-0.01, +0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 94 % | 0 to 1 % | 86 % | too few |
| 7 steep | short | no s, resonance, brightness | -0.01 [-0.08, +0.00] | 83 % | +0.00 [+0.00, +0.04] | 83 % | 0 to 2 % | 37 % | too few |
| 7 steep | short | pitch only | -0.03 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 83 % | 0 to 2 % | 35 % | too few |
| 7 gentle | long | all | -0.00 [-0.01, -0.00] | 96 to 100 % | -0.00 [-0.00, -0.00] | 98 to 100 % | 0 to 1 % | 92 to 100 % | too few |
| 7 gentle | long | no s | -0.02 [-0.03, -0.01] | 96 to 100 % | +0.00 [-0.01, +0.00] | 97 to 99 % | 0 to 1 % | 90 to 98 % | too few |
| 7 gentle | long | no s, resonance | -0.02 [-0.03, +0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 95 % | 0 to 1 % | 89 to 97 % | too few |
| 7 gentle | long | no s, resonance, brightness | -0.04 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 84 % | 0 to 2 % | 34 % | too few |
| 7 gentle | long | pitch only | -0.03 [-0.08, +0.00] | 85 % | +0.00 [+0.00, +0.03] | 85 % | 0 to 2 % | 32 % | too few |
| 7 gentle | short | all | -0.00 [-0.00, -0.00] | 96 to 100 % | -0.00 [-0.00, -0.00] | 98 to 100 % | 0 to 1 % | 93 to 100 % | too few |
| 7 gentle | short | no s | -0.02 [-0.03, -0.01] | 96 to 100 % | -0.01 [-0.02, +0.00] | 97 % | 0 to 1 % | 91 to 98 % | too few |
| 7 gentle | short | no s, resonance | +0.00 [-0.02, +0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 94 % | 0 to 1 % | 88 % | too few |
| 7 gentle | short | no s, resonance, brightness | -0.01 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 82 % | 0 to 2 % | 37 % | too few |
| 7 gentle | short | pitch only | -0.03 [-0.10, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 83 % | 0 to 2 % | 35 % | too few |
| 8 bluetooth | long | all | +0.00 [-0.00, +0.00] | 96 to 100 % | +0.00 [+0.00, +0.00] | 98 to 100 % | 0 to 1 % | 92 to 100 % | too few |
| 8 bluetooth | long | no s | -0.01 [-0.02, -0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 97 % | 0 to 1 % | 90 to 98 % | too few |
| 8 bluetooth | long | no s, resonance | -0.00 [-0.03, +0.00] | 95 to 100 % | +0.00 [-0.01, +0.00] | 94 % | 0 to 1 % | 88 % | too few |
| 8 bluetooth | long | no s, resonance, brightness | -0.04 [-0.09, +0.00] | 86 % | +0.01 [+0.00, +0.04] | 84 % | 0 to 2 % | 37 % | too few |
| 8 bluetooth | long | pitch only | -0.04 [-0.09, +0.00] | 85 % | +0.00 [+0.00, +0.04] | 85 % | 0 to 2 % | 32 % | too few |
| 8 bluetooth | short | all | +0.00 [-0.01, +0.00] | 96 to 100 % | +0.00 [+0.00, +0.00] | 98 to 100 % | 0 to 1 % | 93 to 100 % | too few |
| 8 bluetooth | short | no s | -0.01 [-0.02, +0.00] | 96 to 100 % | +0.00 [-0.01, +0.00] | 95 % | 0 to 1 % | 90 % | too few |
| 8 bluetooth | short | no s, resonance | +0.00 [-0.02, +0.00] | 96 to 100 % | +0.00 [-0.00, +0.00] | 92 % | 0 to 1 % | 86 % | too few |
| 8 bluetooth | short | no s, resonance, brightness | -0.01 [-0.09, +0.00] | 83 % | +0.00 [+0.00, +0.05] | 82 % | 0 to 2 % | 35 % | too few |
| 8 bluetooth | short | pitch only | -0.03 [-0.11, +0.00] | 83 % | +0.00 [+0.00, +0.03] | 82 % | 0 to 2 % | 34 % | too few |

## Each measurement against its own noise band

Median push, female / male, in noise bands; bold: fails the rule.

| Version | Length | f0_med | f0_p90 | f0_sd | ln_s | f2n | ln_speak | vdisp |
|---|---|---|---|---|---|---|---|---|
| 3.4 phone | long | **+0.11 / +0.43** | **+0.89 / +2.47** | **+0.69 / +2.14** | **-1.53 / -0.83** | **-1.37 / -0.22** | **-3.05 / -1.88** | **-0.59 / -0.27** |
| 3.4 phone | short | **+0.11 / +0.42** | **+0.73 / +2.45** | **+0.73 / +2.18** | **-1.64 / -0.84** | **-1.29 / -0.26** | **-3.03 / -1.84** | **-0.64 / -0.28** |
| 3.4 gentle | long | -0.00 / -0.00 | +0.00 / -0.00 | -0.00 / -0.00 | **-0.39 / -0.34** | -0.12 / -0.01 | **-1.07 / -0.52** | -0.03 / -0.02 |
| 3.4 gentle | short | +0.00 / +0.00 | -0.00 / -0.00 | -0.00 / -0.00 | **-0.40 / -0.33** | **-0.14 / -0.02** | **-1.14 / -0.45** | -0.02 / -0.02 |
| 3.9 link | long | +0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | **-1.25 / -0.57** | **-1.03 / -0.09** | **-2.87 / -1.39** | **-0.30 / -0.09** |
| 3.9 link | short | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | **-1.20 / -0.59** | **-1.04 / -0.09** | **-2.80 / -1.41** | **-0.18 / -0.06** |
| 3.9 gentle | long | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | **-0.25 / -0.22** | -0.06 / +0.01 | **-0.79 / -0.37** | -0.02 / -0.01 |
| 3.9 gentle | short | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | **-0.25 / -0.19** | -0.05 / -0.00 | **-0.73 / -0.32** | -0.03 / -0.01 |
| 4.7 steep | long | -0.00 / -0.00 | +0.00 / -0.00 | +0.00 / -0.00 | **-0.31 / -0.08** | **-0.47 / -0.03** | **-1.56 / -0.44** | -0.12 / -0.04 |
| 4.7 steep | short | +0.00 / -0.00 | +0.00 / -0.00 | -0.00 / +0.00 | **-0.26 / -0.07** | **-0.42 / -0.05** | **-1.58 / -0.43** | -0.13 / -0.01 |
| 5.5 steep | long | -0.00 / -0.00 | -0.00 / -0.00 | +0.00 / +0.00 | -0.04 / +0.00 | -0.10 / +0.00 | **-0.77 / -0.06** | -0.03 / -0.01 |
| 5.5 steep | short | +0.00 / +0.00 | +0.00 / -0.00 | +0.00 / +0.00 | -0.04 / +0.01 | -0.09 / -0.00 | **-0.75 / -0.02** | -0.03 / -0.00 |
| 5.5 gentle | long | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | -0.04 / -0.03 | -0.02 / -0.00 | **-0.24 / -0.09** | -0.01 / -0.00 |
| 5.5 gentle | short | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | -0.04 / -0.03 | -0.01 / -0.00 | **-0.20 / -0.04** | -0.00 / -0.00 |
| 7 steep | long | -0.00 / -0.00 | -0.00 / -0.00 | +0.00 / -0.00 | -0.00 / -0.00 | +0.00 / +0.00 | -0.00 / -0.00 | -0.00 / +0.00 |
| 7 steep | short | +0.00 / +0.00 | -0.00 / +0.00 | +0.00 / -0.00 | -0.00 / +0.00 | -0.00 / +0.00 | -0.00 / -0.00 | +0.00 / -0.00 |
| 7 gentle | long | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | -0.01 / -0.01 | -0.00 / -0.00 | -0.05 / -0.00 | -0.00 / -0.00 |
| 7 gentle | short | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 | -0.01 / -0.01 | -0.00 / -0.00 | -0.00 / -0.00 | -0.00 / -0.00 |
| 8 bluetooth | long | +0.00 / -0.00 | +0.00 / +0.00 | +0.00 / -0.00 | -0.00 / +0.01 | +0.01 / +0.01 | +0.00 / +0.00 | +0.01 / +0.00 |
| 8 bluetooth | short | +0.00 / -0.00 | +0.00 / +0.00 | +0.00 / -0.00 | +0.01 / +0.02 | -0.01 / +0.01 | -0.00 / -0.00 | -0.00 / +0.01 |

## The rule

| The app finds a band end | Left out | Measurements that fail |
|---|---|---|
| under 5 kHz | no estimate | f0_med, f0_p90, f0_sd, f2n, ln_s, ln_speak, vdisp |
| 5 to 8 kHz | no estimate | ln_speak |

## What the app's check finds, and the result under the rule

| Version | Length | Under 5 kHz | 5 to 8 kHz | Nothing | Could not check | Female: median shift | Male: median shift | Changes side | No estimate |
|---|---|---|---|---|---|---|---|---|---|
| full | long | 0 to 1 % | 0 to 1 % | 87 % | 12 % | +0.00 [+0.00, +0.00] | +0.00 [+0.00, +0.00] | 0 to 1 % | 0 to 1 % |
| full | short | 0 to 1 % | 0 to 1 % | 79 % | 20 % | +0.00 [+0.00, +0.00] | +0.00 [+0.00, +0.00] | 0 to 1 % | 0 to 1 % |
| 3.4 phone | long | about 95 % | 0 to 1 % | 0 to 1 % | about 5 % | – | – | 0 to 57 % | 98 to 100 % |
| 3.4 phone | short | about 90 % | 0 to 1 % | 0 to 1 % | about 10 % | – | – | 21 to 50 % | 97 to 98 % |
| 3.4 gentle | long | 1 to 3 % | 2 % | 84 % | 12 % | -0.29 [-0.35, -0.25] | -0.14 [-0.16, -0.13] | 1 to 2 % | 9 % |
| 3.4 gentle | short | 2 to 3 % | 2 % | 77 % | 18 % | -0.32 [-0.36, -0.27] | -0.13 [-0.15, -0.11] | 1 to 2 % | 11 % |
| 3.9 link | long | 86 % | 0 to 1 % | 1 % | 12 % | – | -0.45 [-0.48, -0.33] | 3 to 15 % | 89 % |
| 3.9 link | short | 80 % | 0 to 1 % | 0 to 1 % | 18 % | -1.21 [-1.31, -1.10] | -0.38 [-0.50, -0.31] | 8 to 16 % | 84 % |
| 3.9 gentle | long | 1 to 2 % | about 0 % | about 85 % | about 10 % | -0.18 [-0.21, -0.15] | -0.09 [-0.11, -0.08] | 0 to 1 % | 6 % |
| 3.9 gentle | short | 1 to 2 % | 2 % | 77 % | 19 % | -0.18 [-0.22, -0.14] | -0.09 [-0.10, -0.07] | 0 to 1 % | 8 % |
| 4.7 steep | long | about 85 % | 0 to 1 % | about 0 % | about 10 % | -0.44 [-0.68, -0.37] | -0.13 [-0.16, -0.06] | 0 to 10 % | 87 % |
| 4.7 steep | short | 79 % | 0 to 1 % | 2 % | 19 % | -0.44 [-0.51, -0.39] | -0.12 [-0.16, -0.05] | 0 to 7 % | 81 % |
| 5.5 steep | long | 0 to 1 % | 76 % | 12 % | 12 % | -0.10 [-0.12, -0.07] | -0.01 [-0.03, -0.00] | 0 to 6 % | 76 % |
| 5.5 steep | short | 0 to 1 % | about 70 % | about 10 % | about 20 % | -0.11 [-0.14, -0.09] | -0.01 [-0.02, +0.00] | 0 to 5 % | 71 % |
| 5.5 gentle | long | 0 to 1 % | about 0 % | about 85 % | about 15 % | -0.03 [-0.04, -0.02] | -0.02 [-0.03, -0.02] | 0 to 1 % | 2 % |
| 5.5 gentle | short | 0 to 1 % | 2 % | 78 % | 19 % | -0.03 [-0.04, -0.02] | -0.01 [-0.02, -0.01] | 0 to 1 % | 3 % |
| 7 steep | long | 0 to 1 % | 63 % | 25 % | 12 % | -0.00 [-0.00, +0.00] | +0.00 [-0.00, +0.00] | 0 to 4 % | 63 % |
| 7 steep | short | 0 to 1 % | about 60 % | about 20 % | about 20 % | -0.00 [-0.00, +0.00] | +0.00 [-0.00, +0.00] | 0 to 3 % | 59 % |
| 7 gentle | long | 0 to 1 % | about 0 % | about 85 % | about 15 % | -0.00 [-0.01, -0.00] | -0.00 [-0.00, -0.00] | 0 to 1 % | 2 % |
| 7 gentle | short | 0 to 1 % | about 0 % | about 80 % | about 20 % | -0.00 [-0.00, -0.00] | -0.00 [-0.00, -0.00] | 0 to 1 % | 2 % |
| 8 bluetooth | long | 0 to 1 % | about 5 % | about 85 % | about 10 % | +0.00 [-0.00, +0.00] | +0.00 [+0.00, +0.00] | 0 to 1 % | 7 % |
| 8 bluetooth | short | 0 to 1 % | 7 % | 75 % | 18 % | +0.00 [-0.01, +0.00] | +0.00 [+0.00, +0.00] | 0 to 1 % | 7 % |

## The shown range

| Band end | Left out | Length | Factor | Holds, other half |
|---|---|---|---|---|
| under 5 kHz | all | long | 1.95 | 87 % |
| under 5 kHz | all | short | 1.90 | 86 % |
| under 5 kHz | no s | long | 1.50 | 87 % |
| under 5 kHz | no s | short | 1.45 | 87 % |
| under 5 kHz | no s, resonance | long | 1.45 | 89 % |
| under 5 kHz | no s, resonance | short | 1.30 | 87 % |
| under 5 kHz | no s, resonance, brightness | long | 1.25 | 89 % |
| under 5 kHz | no s, resonance, brightness | short | 1.30 | 89 % |
| under 5 kHz | pitch only | long | 1.35 | 90 % |
| under 5 kHz | pitch only | short | 1.40 | 89 % |
| 5 to 8 kHz | all | long | 1.00 | 99 % |
| 5 to 8 kHz | all | short | 1.00 | 99 % |
| 5 to 8 kHz | no s | long | 1.00 | 99 % |
| 5 to 8 kHz | no s | short | 1.00 | 98 % |
| 5 to 8 kHz | no s, resonance | long | 1.00 | 99 % |
| 5 to 8 kHz | no s, resonance | short | 1.00 | 98 % |
| 5 to 8 kHz | no s, resonance, brightness | long | 1.05 | 92 % |
| 5 to 8 kHz | no s, resonance, brightness | short | 1.15 | 91 % |
| 5 to 8 kHz | pitch only | long | 1.05 | 90 % |
| 5 to 8 kHz | pitch only | short | 1.20 | 92 % |
