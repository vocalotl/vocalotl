# Map dimensions: results

Registration: `docs/research/prereg-map-dimensions.md` (committed 1214444 before any run; Amendment 1 committed bff7ceb before confirm). Code: `bench/map_dimensions.py` (frozen at e1a1aa3; synthetic tests `bench/test_map_dimensions.py`, run in CI), workflow `.github/workflows/map-dimensions.yml`. Common Voice dev speakers of folds 0-3 only; no locked list, fold 4 or test fold was read. Aggregates only. Counts of Common Voice speakers and speaker pairs are rounded down to tens ("under 10" below that, then with no figure of their own), so that no small group can be worked out.

## Answer

- **Pitch × resonance (c) is the only registered space that passes**: stable across Common Voice sessions in both sexes (multivariate reliability R 0.82 F, 0.77 M; devices not tested: under 10 F and 30 M device-change pairs, under the 60 required) and meets the corpus-shift rule against LibriSpeech and VCTK (residual shifts remain, e.g. ln s against VCTK in F 0.37 [0.04, 0.73]).
- **The full model space fails stability** (R 0.52 F, 0.53 M; shrunk 0.61 / 0.57; without F0 variability and dispersion 0.65 / 0.61). A 12-clip session moves a person about as far in 7-D as the typical gap between two people of the same sex (displacement ratio 0.62-0.65).
- **Model-space neighbours do sound more alike**: speaker-embedding similarity of the 10 nearest voices is higher in the model space than in pitch × resonance, LibriSpeech +0.025 [0.022, 0.027], Common Voice +0.020 [0.018, 0.022] (VCTK, 84 speakers: no difference, -0.000 [-0.008, 0.007]). The neighbours are also closer on held-out H1\*-H2\*, CPPS and syllable rate in LibriSpeech and Common Voice, and on creak share in LibriSpeech (in Common Voice the creak interval includes 0: -0.013 [-0.026, 0.001]). Part of this may be channel, not voice: the /s/ peak and F2 are channel-sensitive, and ECAPA embeddings, H1\*-H2\* and CPPS all carry channel, so recording-condition similarity can raise the score of the model space (see the erratum). So the owner's observation ("nearby voices don't actually sound the same") is right, and the model's other cues help. But one session places a person too unreliably in that space to draw distances from it.
- **One model coordinate passes on its own:** x, the model's gender direction (the pooled-covariance discriminant over all 7 cues): ICC 0.87 F, 0.81 M; meets the corpus-shift rule against both reference corpora (but x against LibriSpeech in F, offsets removed, is -0.17 [-0.30, -0.02], a small shift).
- **No 2-D drawing keeps the 7-D neighbours**: 4% of a voice's 10 nearest in 7-D are among its 10 nearest in any of the 2-D drawings.
- **No secondary measure qualifies** (syllable rate, creak share, /s/ centre of gravity, vowel hull area). Pause pattern could not be tested on Common Voice (single prompts).

## Runs and inputs

| run | phase | code | status |
|---|---|---|---|
| 50902500549 | explore | 2f8a90b | valid |
| 50903470017 | explore | add66f7 | **invalid, discarded**: new `*_frames.jsonl` assets of release `cv-sessions` (another study, uploaded between runs) matched the download pattern; fixed in e1a1aa3 (name check, workflow filter, frozen hashes) |
| 50904491071 | explore | e1a1aa3 | valid; reference explore result (same point estimates as 50902500549) |
| 50905146868 | **confirm (scored once)** | bff7ceb (script as e1a1aa3) | valid |

Inputs: the 19 dev session files of the per-session pass (dsp fd837ef; sha256 in `bench/map_dimensions_frozen.json`, checked by the script on confirm); `data/cues/{librispeech,vctk,commonvoice}.speakers.v3*.jsonl` (sha256 0a4e989a…, ee6fcd7a…, f1fb60b6…); `bench/m3/m3_model.json` a4d1d73d…, `bench/m3/frozen_params.json` 979772969d…; ECAPA embeddings (`bench/m3/EMBEDDINGS.md`). Confirm artifact `map-dimensions-confirm`: `map_dimensions_confirm.md` sha256 f3c766e7…, `.json` 7ece140e….

Confirm counts: Common Voice 90 F, 310 M speakers in the phase (90 F and 310 M with 2+ positions); 10 band-limited speakers; /s/ peak missing in 66 sessions, F0 in under 10, no position in under 10. Reference voices (confirm phase): LibriSpeech 1,497, VCTK 84, Common Voice 3,521; 99 with a blanked cue; 5,102 with an embedding.

## Explore (20%; not the scored result)

20 F, 70 M speakers. (a) R 0.55 F / 0.53 M, (a2) 0.62 / 0.60 (corrected 2026-12-21, see the erratum), (a3) 0.66 / 0.59, (b) 0.79 / 0.63, (c) 0.80 / 0.77. x ICC 0.93 / 0.80. LibriSpeech embedding (a) - (c) +0.014 [0.009, 0.019], (b) - (c) -0.009. y choice: y1 (overlap 0.092 against 0.100, within the tie margin). Full tables in the explore artifacts.

## Confirm (80%; scored once)

### T1 Stability across sessions (Common Voice dev, within sex)

Per coordinate: speakers; ICC(1,1) [95%]; SDC / 10th-90th range; device-change pairs n / ICC; verdict.

| coordinate | F | M | both sexes |
|---|---|---|---|
| f0_med | 90; 0.83 [0.72, 0.91]; 0.56; dev.chg under 10; pass | 310; 0.80 [0.74, 0.85]; 0.51; dev.chg 30/0.76; pass | **pass** |
| f0_p90 | 90; 0.80 [0.71, 0.87]; 0.53; dev.chg under 10; pass | 310; 0.63 [0.51, 0.74]; 0.76; dev.chg 30/0.59; fail | **fail** |
| f0_sd | 90; 0.50 [0.34, 0.61]; 1.08; dev.chg under 10; fail | 310; 0.57 [0.43, 0.69]; 0.99; dev.chg 30/0.60; fail | **fail** |
| ln_s | 90; 0.85 [0.77, 0.90]; 0.42; dev.chg under 10; pass | 310; 0.76 [0.70, 0.80]; 0.63; dev.chg 30/0.75; pass | **pass** |
| f2n | 90; 0.73 [0.62, 0.80]; 0.60; dev.chg under 10; pass | 310; 0.64 [0.55, 0.71]; 0.78; dev.chg 30/0.63; fail | **fail** |
| ln_speak | 90; 0.66 [0.48, 0.80]; 0.86; dev.chg under 10; fail | 290; 0.72 [0.66, 0.78]; 0.64; dev.chg 30/0.65; pass | **fail** |
| vdisp | 90; 0.29 [0.12, 0.46]; 1.11; dev.chg under 10; fail | 290; 0.34 [0.25, 0.42]; 1.16; dev.chg 30/0.25; fail | **fail** |
| x (discriminant) | 90; 0.87 [0.80, 0.92]; 0.43; dev.chg under 10; pass | 310; 0.81 [0.76, 0.85]; 0.51; dev.chg 30/0.82; pass | **pass** |
| y1 (PC1 of the rest) | 90; 0.39 [0.20, 0.66]; 1.21; dev.chg under 10; fail | 310; 0.37 [0.22, 0.51]; 1.51; dev.chg 30/0.12; fail | **fail** |
| y2 (resonance beyond x) | 90; 0.50 [0.32, 0.64]; 0.90; dev.chg under 10; fail | 310; 0.55 [0.45, 0.62]; 0.99; dev.chg 30/0.24; fail | **fail** |
| syllable rate | 90; 0.66 [0.53, 0.74]; 0.67; dev.chg under 10; fail | 310; 0.63 [0.56, 0.69]; 0.75; dev.chg 30/0.73; fail | **fail** |
| creak share | 90; 0.09 [-0.06, 0.21]; 4.92; dev.chg under 10; fail | 310; 0.13 [0.01, 0.31]; 2.80; dev.chg 30/0.11; fail | **fail** |
| ln /s/ centre of gravity | 90; 0.72 [0.52, 0.84]; 0.92; dev.chg under 10; fail | 290; 0.76 [0.70, 0.81]; 0.57; dev.chg 30/0.63; pass | **fail** |
| ln vowel hull area | 90; 0.24 [0.03, 0.43]; 1.13; dev.chg under 10; fail | 290; 0.30 [0.18, 0.41]; 1.37; dev.chg 30/0.45; fail | **fail** |

Per space: speakers; multivariate reliability R [95%]; displacement ratio; verdict.

| space | F | M | both sexes |
|---|---|---|---|
| (a) model space 7-D | 90; R 0.52 [0.43, 0.59]; disp 0.65; fail (R 0.52 < 0.7; R lower bound 0.43 < 0.6; displacement ratio 0.65 > 0.55) | 310; R 0.53 [0.48, 0.57]; disp 0.62; fail (R 0.53 < 0.7; R lower bound 0.48 < 0.6; displacement ratio 0.62 > 0.55) | **fail** |
| (a2) model space, shrunk 7-D | 90; R 0.61 [0.50, 0.69]; disp 0.58; fail (R 0.61 < 0.7; R lower bound 0.50 < 0.6; displacement ratio 0.58 > 0.55) | 310; R 0.57 [0.52, 0.61]; disp 0.59; fail (R 0.57 < 0.7; R lower bound 0.52 < 0.6; displacement ratio 0.59 > 0.55) | **fail** |
| (a3) model space without F0 variability and dispersion, 5-D | 90; R 0.65 [0.54, 0.73]; disp 0.48; fail (R 0.65 < 0.7; R lower bound 0.54 < 0.6) | 310; R 0.61 [0.56, 0.66]; disp 0.51; fail (R 0.61 < 0.7; R lower bound 0.56 < 0.6) | **fail** |
| (b) drawing x, y1 | 90; R 0.73 [0.56, 0.86]; disp 0.43; fail (R lower bound 0.56 < 0.6) | 310; R 0.56 [0.46, 0.65]; disp 0.43; fail (R 0.56 < 0.7; R lower bound 0.46 < 0.6) | **fail** |
| (c) pitch x resonance | 90; R 0.82 [0.74, 0.88]; disp 0.39; pass | 310; R 0.77 [0.73, 0.80]; disp 0.43; pass | **pass** |

Within-speaker (cross-session) SD per coordinate of each space, F / M (position uncertainty of one 12-clip session):

- (a) model space 7-D: F 0.59, 0.59, 0.63, 0.53, 0.71, 0.56, 1.07; between 0.82, 0.54, 0.57, 0.86, 0.76, 0.72, 0.67. M 0.66, 0.94, 0.79, 0.68, 0.82, 0.62, 0.96; between 0.78, 0.79, 0.87, 0.93, 0.84, 0.96, 0.66
- (a2) model space, shrunk 7-D: F 0.50, 0.40, 0.45, 0.33, 0.38, 0.40, 0.52; between 0.73, 0.42, 0.43, 0.65, 0.52, 0.55, 0.33. M 0.53, 0.66, 0.56, 0.42, 0.44, 0.44, 0.46; between 0.67, 0.57, 0.63, 0.62, 0.51, 0.69, 0.33
- (a3) model space without F0 variability and dispersion, 5-D: F 0.54, 0.44, 0.54, 0.70, 0.55; between 0.88, 0.54, 0.87, 0.75, 0.72. M 0.59, 0.89, 0.67, 0.81, 0.62; between 0.87, 0.93, 0.93, 0.85, 0.96
- (b) drawing x, y1: F 0.41, 0.59; between 1.09, 0.47. M 0.48, 0.99; between 0.98, 0.75
- (c) pitch x resonance: F 0.45, 0.44; between 0.93, 0.99. M 0.49, 0.55; between 0.95, 0.95

Neighbour stability: share of the 10 nearest reference voices (this phase's LibriSpeech + VCTK) in common between a speaker's two largest sessions:

| space | F | M |
|---|---|---|
| (a) model space 7-D | 0.16 [0.12, 0.20] (n 90) | 0.17 [0.15, 0.19] (n 310) |
| (a2) model space, shrunk 7-D | 0.23 [0.19, 0.27] (n 90) | 0.22 [0.19, 0.24] (n 310) |
| (a3) model space without F0 variability and dispersion, 5-D | 0.20 [0.15, 0.25] (n 90) | 0.19 [0.17, 0.22] (n 310) |
| (b) drawing x, y1 | 0.14 [0.09, 0.20] (n 90) | 0.12 [0.10, 0.15] (n 310) |
| (c) pitch x resonance | 0.14 [0.09, 0.19] (n 90) | 0.09 [0.07, 0.11] (n 310) |

### T2 Corpus shift (Common Voice sessions against dev reference speakers; CV between-speaker SD units; strata sex x F0 tercile)

| coordinate | variant | reference | F shift [95%] | M shift [95%] | rule in both sexes |
|---|---|---|---|---|---|
| f0_med | raw | librispeech | 0.01 [-0.11, 0.12] | -0.06 [-0.14, 0.03] | met |
| f0_med | raw | vctk | -0.01 [-0.21, 0.19] | -0.15 [-0.36, 0.16] | met |
| f0_med | offsets removed | librispeech | 0.01 [-0.11, 0.12] | -0.06 [-0.14, 0.03] | met |
| f0_med | offsets removed | vctk | -0.01 [-0.21, 0.19] | -0.15 [-0.36, 0.14] | met |
| f0_p90 | raw | librispeech | -0.29 [-0.42, -0.11] | -0.23 [-0.34, -0.15] | met |
| f0_p90 | raw | vctk | 0.38 [0.15, 0.68] | 0.36 [0.15, 0.61] | met |
| f0_p90 | offsets removed | librispeech | -0.29 [-0.43, -0.11] | -0.23 [-0.34, -0.15] | met |
| f0_p90 | offsets removed | vctk | 0.38 [0.13, 0.68] | 0.36 [0.15, 0.62] | met |
| f0_sd | raw | librispeech | -0.54 [-0.79, -0.21] | -0.36 [-0.57, -0.20] | not met |
| f0_sd | raw | vctk | 0.65 [0.25, 1.07] | 0.87 [0.43, 1.04] | not met |
| f0_sd | offsets removed | librispeech | -0.23 [-0.48, 0.10] | -0.17 [-0.38, -0.02] | met |
| f0_sd | offsets removed | vctk | -0.55 [-0.92, -0.12] | 0.15 [-0.27, 0.32] | not met |
| ln_s | raw | librispeech | 0.08 [-0.16, 0.28] | 0.14 [-0.02, 0.30] | met |
| ln_s | raw | vctk | 0.37 [0.03, 0.72] | 0.43 [-0.21, 0.87] | met |
| ln_s | offsets removed | librispeech | 0.08 [-0.16, 0.28] | 0.14 [-0.01, 0.30] | met |
| ln_s | offsets removed | vctk | 0.37 [0.04, 0.73] | 0.43 [-0.21, 0.85] | met |
| f2n | raw | librispeech | -0.34 [-0.62, -0.06] | -0.10 [-0.22, 0.10] | met |
| f2n | raw | vctk | 0.11 [-0.30, 0.52] | 0.30 [-0.08, 0.69] | met |
| f2n | offsets removed | librispeech | -0.34 [-0.60, -0.06] | -0.10 [-0.22, 0.10] | met |
| f2n | offsets removed | vctk | 0.11 [-0.33, 0.53] | 0.30 [-0.06, 0.70] | met |
| ln_speak | raw | librispeech | -0.22 [-0.43, -0.00] | 0.58 [0.39, 0.74] | not met |
| ln_speak | raw | vctk | -0.83 [-1.08, -0.46] | -0.03 [-0.68, 0.70] | not met |
| ln_speak | offsets removed | librispeech | -0.63 [-0.84, -0.42] | 0.26 [0.09, 0.42] | not met |
| ln_speak | offsets removed | vctk | -0.56 [-0.78, -0.19] | 0.17 [-0.48, 0.87] | not met |
| vdisp | raw | librispeech | 0.13 [-0.21, 0.53] | 0.11 [-0.12, 0.36] | met |
| vdisp | raw | vctk | 0.36 [-0.14, 0.96] | 0.35 [0.13, 1.13] | not met |
| vdisp | offsets removed | librispeech | -0.04 [-0.39, 0.37] | -0.06 [-0.28, 0.20] | met |
| vdisp | offsets removed | vctk | -0.33 [-0.83, 0.21] | -0.33 [-0.55, 0.45] | met |
| x (discriminant) | raw | librispeech | -0.12 [-0.24, 0.05] | 0.13 [0.03, 0.25] | met |
| x (discriminant) | raw | vctk | 0.02 [-0.23, 0.23] | 0.11 [-0.17, 0.40] | met |
| x (discriminant) | offsets removed | librispeech | -0.17 [-0.30, -0.02] | 0.07 [-0.03, 0.18] | met |
| x (discriminant) | offsets removed | vctk | 0.09 [-0.15, 0.31] | 0.19 [-0.09, 0.48] | met |
| y1 | raw | librispeech | -0.61 [-0.91, -0.30] | -0.52 [-0.65, -0.37] | not met |
| y1 | raw | vctk | 1.03 [0.58, 1.43] | 0.64 [0.32, 0.83] | not met |
| y1 | offsets removed | librispeech | -0.66 [-0.97, -0.36] | -0.55 [-0.68, -0.39] | not met |
| y1 | offsets removed | vctk | 1.49 [1.03, 1.89] | 0.93 [0.63, 1.13] | not met |
| syllable rate | raw | librispeech | -0.24 [-0.56, 0.03] | -0.13 [-0.31, 0.00] | met |
| syllable rate | raw | vctk | -1.43 [-1.89, -0.92] | -1.55 [-1.90, -0.99] | not met |
| creak share | raw | librispeech | -0.29 [-0.37, 0.05] | -0.30 [-0.44, -0.18] | met |
| creak share | raw | vctk | -0.14 [-0.36, 0.04] | -0.06 [-0.19, 0.10] | met |
| ln /s/ centre of gravity | raw | librispeech | -0.01 [-0.25, 0.14] | 0.62 [0.49, 0.78] | not met |
| ln /s/ centre of gravity | raw | vctk | -0.52 [-0.76, -0.23] | -0.06 [-0.56, 0.74] | not met |
| ln vowel hull area | raw | librispeech | -1.19 [-1.57, -0.94] | -1.29 [-1.51, -1.08] | not met |
| ln vowel hull area | raw | vctk | -0.28 [-0.92, 0.11] | -0.51 [-0.88, -0.08] | not met |

Length of the stratified median shift vector in (a), offsets removed, in units of the root mean between-speaker variance per dimension:

- librispeech: F 1.00, M 0.56
- vctk: F 1.81, M 1.12

### T3 Missing cues

Sessions with all 7 cues observed: 1457. /s/ peak blanked and filled: coverage of the 95% interval 0.94 (criterion 0.9-0.99: met); conditional SD / pooled within-gender SD 1.12; median displacement in (a) / median cross-session displacement 0.30.
Three F0 cues blanked and filled (descriptive): coverage f0_med 0.94, f0_p90 0.95, f0_sd 0.96; displacement / cross-session displacement 0.62.

### T4 Similarity: embedding cosine of the 10 nearest voices (same corpus, both sexes)

| pool | n | random / ceiling | (a) sim (gap share) | (b) sim (gap share) | (c) sim (gap share) | (a) - (c) [95%] | (b) - (c) [95%] |
|---|---|---|---|---|---|---|---|
| librispeech | 1484 | 0.106 / 0.438 | 0.198 (0.28) | 0.163 (0.17) | 0.173 (0.20) | 0.0248 [0.0220, 0.0274] | -0.0098 [-0.0126, -0.0070] |
| vctk | 84 | 0.169 / 0.361 | 0.262 (0.48) | 0.245 (0.40) | 0.262 (0.48) | -0.0004 [-0.0080, 0.0072] | -0.0170 [-0.0250, -0.0091] |
| commonvoice | 3430 | 0.134 / 0.496 | 0.217 (0.23) | 0.184 (0.14) | 0.197 (0.17) | 0.0198 [0.0180, 0.0217] | -0.0134 [-0.0152, -0.0114] |

- librispeech: (a3) sim 0.197 (gap share 0.27); (a3) - (c) 0.0240 [0.0215, 0.0267]
- librispeech, secondary measure added to (a), minus (a): a+syllable rate -0.0023 [-0.0041, -0.0006]; a+creak share -0.0007 [-0.0014, 0.0000]; a+ln /s/ centre of gravity 0.0001 [-0.0008, 0.0011]; a+ln vowel hull area -0.0007 [-0.0020, 0.0004]
- vctk: (a3) sim 0.262 (gap share 0.48); (a3) - (c) -0.0003 [-0.0075, 0.0073]
- vctk, secondary measure added to (a), minus (a): a+syllable rate -0.0009 [-0.0059, 0.0043]; a+creak share -0.0002 [-0.0016, 0.0011]; a+ln /s/ centre of gravity 0.0004 [-0.0022, 0.0032]; a+ln vowel hull area -0.0023 [-0.0068, 0.0020]
- commonvoice: (a3) sim 0.216 (gap share 0.23); (a3) - (c) 0.0194 [0.0176, 0.0211]
- commonvoice, secondary measure added to (a), minus (a): a+syllable rate 0.0008 [-0.0003, 0.0020]; a+creak share -0.0008 [-0.0014, -0.0002]; a+ln /s/ centre of gravity 0.0006 [-0.0001, 0.0014]; a+ln vowel hull area -0.0011 [-0.0020, -0.0001]

Held-out descriptors: mean |difference| to the 10 neighbours in pool SD units ((a), (c), (a) - (c) [95%]; negative = (a) neighbours closer):

| pool | measure | (a) | (c) | (a) - (c) |
|---|---|---|---|---|
| librispeech | creak share | 0.29 | 0.39 | -0.100 [-0.121, -0.081] |
| librispeech | syllable rate | 1.08 | 1.12 | -0.039 [-0.056, -0.021] |
| librispeech | H1*-H2* | 0.86 | 0.97 | -0.109 [-0.126, -0.093] |
| librispeech | CPPS (vowels) | 1.01 | 1.05 | -0.041 [-0.057, -0.026] |
| vctk | creak share | 0.30 | 0.27 | 0.031 [-0.000, 0.069] |
| vctk | syllable rate | 1.11 | 1.20 | -0.086 [-0.141, -0.034] |
| vctk | H1*-H2* | 0.68 | 0.70 | -0.017 [-0.055, 0.022] |
| vctk | CPPS (vowels) | 1.06 | 1.07 | -0.011 [-0.059, 0.035] |
| commonvoice | creak share | 0.41 | 0.42 | -0.013 [-0.026, 0.001] |
| commonvoice | syllable rate | 1.08 | 1.10 | -0.013 [-0.024, -0.002] |
| commonvoice | H1*-H2* | 0.87 | 0.95 | -0.082 [-0.093, -0.071] |
| commonvoice | CPPS (vowels) | 0.99 | 1.03 | -0.037 [-0.048, -0.026] |

LibriSpeech: mean embedding cosine by decile of (a) distance:

| (a) distance | cosine |
|---|---|
| 0.40-2.21 | 0.176 |
| 2.21-2.73 | 0.148 |
| 2.73-3.20 | 0.130 |
| 3.20-3.68 | 0.114 |
| 3.68-4.20 | 0.099 |
| 4.20-4.73 | 0.089 |
| 4.73-5.27 | 0.082 |
| 5.27-5.84 | 0.079 |
| 5.84-6.59 | 0.074 |
| 6.59-14.31 | 0.071 |

### T5 Drawing faithfulness (this phase's reference voices, all corpora, offsets removed; chosen y: y1)

| drawing | n | 10-NN overlap with (a) | Spearman of distances | trustworthiness k=10 | verdict |
|---|---|---|---|---|---|
| (b) x, y1 | 5102 | 0.04 | 0.81 | 0.80 | projection |
| (c) pitch x resonance | 5102 | 0.04 | 0.78 | 0.81 | projection |
| (b) x, y2 | 5102 | 0.04 | 0.80 | 0.81 | projection |

### Verdicts by the registered rules

| | T1 (both sexes) | T2 corpus rule, offsets removed (both sexes) | T4 vs (c), LibriSpeech | T5 |
|---|---|---|---|---|
| (a) model space 7-D | fail (R 0.52 / 0.53) | fails for LibriSpeech and VCTK (/s/ peak; F0 variability for VCTK) | +0.025 [0.022, 0.027]: better | — |
| (a2) shrunk | fail (0.61 / 0.57) | as (a) | = (a) | — |
| (a3) 5-D (explore-derived) | fail (0.65 / 0.61) | fails (/s/ peak) | +0.024 [0.022, 0.027]: better | — |
| (b) x, y1 drawing | fail (0.73 F, lower end 0.56; 0.56 M) | y1 fails both | -0.010 [-0.013, -0.007]: worse | projection (overlap 0.04) |
| (c) pitch × resonance | **pass** (0.82 / 0.77; displacement 0.39 / 0.43) | **met** for LibriSpeech and VCTK | baseline | projection (overlap 0.04) |
| x alone | **pass** (ICC 0.87 / 0.81) | **met** for both | — | — |
| F0 median, ln s | **pass** each | met for both | — | — |
| other 5 cues, y1, y2 | fail | — | — | — |
| secondary measures | fail | syllable rate, /s/ CoG, hull area fail | adding any to (a): no gain (-0.002 to +0.001) | — |

Device-change pairs (different native sample rate): under 10 F and 30 M, under 60, so the device check is "not tested" everywhere. Missing /s/ peak: the filled value's 95% interval covers the true one 94% of the time (criterion met), it widens to 1.12 within-gender SD, and it moves the 7-D position by 0.30 of a typical cross-session move; missing F0 cues move it by 0.62.

### Predictions next to outcomes (Amendment 1, final predictions)

| Prediction | Outcome | Met |
|---|---|---|
| (a), (a2), (a3) fail, R 0.45-0.68 | 0.52/0.53, 0.61/0.57, 0.65/0.61 | yes |
| (b) fails in M, R 0.50-0.72 | 0.56 (F fails too, lower end 0.56) | yes |
| (c) passes in M (0.70-0.85); F uncertain (0.65-0.85) | 0.77 pass; F 0.82 pass | yes |
| x passes both sexes, ICC 0.72-0.92, SDC/range < 0.60; device check not tested | 0.87 / 0.81; 0.43 / 0.51; under 10 and 30 pairs | yes |
| F0 median passes both; ln s in at most one sex; the other five cues, y1, y2 fail | F0 median and ln s both pass in both sexes; the rest fail | ln s no, rest yes |
| x within the corpus rule against both references | met | yes |
| F0 variability outside against both | outside for VCTK; within for LibriSpeech after offsets | partly |
| a model cue outside against VCTK | F0 variability, /s/ peak | yes |
| LibriSpeech: F upper range, F2, /s/ peak near the limit | /s/ peak fails (F -0.63); upper range and F2 within | (uncertain call) |
| filled /s/ coverage 0.92-0.96; displacement 0.2-0.4 | 0.94; 0.30 | yes |
| (a) - (c) LibriSpeech +0.008 to +0.020, interval above 0 | +0.025 [0.022, 0.027] | direction yes, size above range |
| (a3) - (c) above 0; (b) - (c) below 0; Common Voice same directions | yes; yes; yes | yes |
| VCTK in the direction of LibriSpeech | -0.000 [-0.008, 0.007] | no |
| T5 overlap 0.06-0.14, Spearman 0.75-0.85, "projection" | 0.04; 0.78-0.81; projection | overlap no, rest yes |
| neighbour stability (b) 0.32-0.45, (a2) 0.30-0.42, (a) 0.22-0.34, (c) 0.25-0.38 | 0.14/0.12, 0.23/0.22, 0.16/0.17, 0.14/0.09 | no (all lower; the confirm pool is 4 times the explore pool, which the prediction ignored; order (a2) > (a3) > (a) > (b) ≥ (c)) |
| no secondary measure passes T1; syllable rate and hull area fail T2 | none passes (/s/ CoG passes in M only); both fail T2 | yes |

The registration's priors: per-cue ICC ranges met except F0 upper range in M (0.63 < 0.65) and x in F (0.87 > 0.85); (a2) "may pass" did not; (a) displacement 0.65-0.80 against 0.65 / 0.62 (M below).

## Decision (registered rule)

- The map stays **pitch × resonance**, with LibriSpeech and VCTK reference voices (both pass the corpus rule for F0 median and ln s). It is now tested, not assumed: stable across sessions in both sexes (devices not tested) and within the corpus-shift rule (not free of shift: ln s against VCTK in F 0.37 [0.04, 0.73]).
- The model space is **not shown as distance**: it fails T1 (and the corpus rule through the /s/ peak). Its better neighbour similarity is real, but under the rule a space that fails T1 is not used.
- No secondary measure becomes a map coordinate or a similarity factor.

What the result does and does not say:
- The model space fails because one 12-clip session is a noisy reading of F0 variability, vowel dispersion, upper range, F2 and the /s/ peak, and the Mahalanobis metric gives each as much weight as F0 median. Sessions differ in text and device and pool joined clips, so the app's one passage on one device should do better; that is untested.
- By the Spearman-Brown relation (derived, not tested here), averaging a user's position over 2 sessions would give R about 0.69 in (a) and 0.76 in (a3); over 3 sessions about 0.77 and 0.82. A model-space "voices similar to yours" from several sessions is a candidate for a new registration.
- Neighbour lists move a lot between sessions in every space (2 of 10 reference voices kept in (a2), 1 of 10 in (c), out of about 1,600 references): any list of "closest voices" from one session is volatile, whatever the space.
- ECAPA similarity is a proxy for "sounds alike"; VCTK (84 speakers) shows no difference.

## Recommendation for the designer (no UI built)

- **Axes:** keep pitch (F0 median) horizontally and resonance vertically, scaled in within-gender SDs so a step means the same on both axes. Optionally a third, separate 1-D strip for the model's overall direction x (stable, within the corpus-shift rule); it shows position only, no percentage or gender words, and it is not a distance between voices.
- **What distance means:** distance on the map is pitch-and-resonance distance only. Voices near you share pitch and resonance, not necessarily the rest of the voice. Say this once, in "How this is measured", not on the card.
- **Uncertainty:** draw the user as a soft region, not a dot. One session's position wobbles by about 0.45-0.55 within-gender SD on each axis (95% about ±1 SD), so references inside that region are "about as close". Several sessions can be shown as their mean with a tighter region.
- **Voices similar to yours:** today, nearest on the map, shown as a short list that highlights the voices on the map, without claiming they sound the same. Do not let the plot suggest closeness on cues it does not draw: no 2-D layout keeps the full model's neighbours.
- **Missing cues** do not affect this map (pitch and resonance only); a session without tracked pitch has no position.

## Threats

The model was fitted on all dev folds (including these speakers' pooled lines and the reference speakers), so neither T1 nor T4 is fully independent of the fit. Sessions are not days; devices are unknown (native sample rate only). (a3) was defined after explore and is labelled so. The neighbour-stability predictions ignored the pool size. Embeddings encode channel and accent; T4 is within-corpus for that reason.

## Erratum (2026-12-21, after an independent review; no result was re-scored)

- **Explore numbers from a discarded run.** Amendment 1 of the registration and the explore paragraph above quoted (a) R 0.50 F / 0.53 M and (a2) 0.60 / 0.61, which came from run 50903470017, the run discarded for reading the `_frames` files. The valid explore runs (50902500549, 50904491071) give (a) 0.55 / 0.53 and (a2) 0.62 / 0.60. The explore paragraph is corrected; the registration is left as committed. The frozen quantities (Σ_e, y, y1 direction) were taken from the valid run 50904491071 and are unaffected; confirm is unaffected.
- **Devices.** "Stable across sessions and devices" overclaimed: the device-change check had under 10 F and 30 M pairs, under the 60 required, so it is "not tested" for every coordinate and space.
- **Corpus shift.** "No corpus shift" / "free of corpus shift" overclaimed (also in `docs/plan.md`): the coordinates meet the registered rule (|shift| ≤ 0.5, interval within ±1.0), but some shifts are not zero, e.g. ln s against VCTK in F 0.37 [0.04, 0.73] and x against LibriSpeech in F (offsets removed) -0.17 [-0.30, -0.02].
- **Creak share in Common Voice.** The (a) - (c) difference is -0.013 [-0.026, 0.001]; its interval includes 0, so the neighbours are not shown to be closer on creak share in Common Voice.
- **Similarity and channel.** The ECAPA and held-out results are within-corpus but not within recording condition. The /s/ peak and F2 are channel-sensitive, and ECAPA embeddings, H1\*-H2\* and CPPS carry channel; part of the model space's advantage over pitch × resonance may be shared recording conditions rather than voice. Round 2 (`docs/research/prereg-map-dimensions-2.md`) adds a channel control.
- **Reference speakers' missing cues.** The registration filled every missing cue with Σ_c + diag(τ²); the code filled reference speakers' (known corpus) with Σ_c alone (τ² = 0) and only Common Voice sessions with τ². This affects the 99 confirm references with a blanked cue. Round 2 registers the τ² = 0 choice for references explicitly.
- **Amendment 1 item 3 changed the T2 wording.** The registration applied the corpus rule to "every coordinate of the space" (the whitened coordinates); Amendment 1 applied it to the cues the space uses (offsets removed). This was a change of the rule, made before confirm, not a clarification.
- **All missed prior predictions** (the registration's priors, before Amendment 1, against confirm): F0 upper range ICC in M 0.63 (prior 0.65-0.85); x ICC in F 0.87 (prior 0.60-0.85); /s/ centre of gravity ICC in M 0.76 (prior 0.40-0.75); creak share ICC 0.09 / 0.13 (prior 0.30-0.60); (a2) R in M 0.57 (prior 0.60-0.80) and "(a2) may pass" did not; (a) displacement ratio in M 0.62 (prior 0.65-0.80); neighbour stability of (c) 0.14 / 0.09 (prior 0.20-0.40); F0 variability of sessions against long speaker lines differs by more than 0.5 SD (raw -0.54 F against LibriSpeech, 0.65 / 0.87 against VCTK; prior "up to 0.5"); T5 neighbour overlap of (b) 0.04 (prior 0.10-0.30) and of (c) 0.04 (prior 0.05-0.20); T5 Spearman of (b) 0.81 (prior 0.55-0.80). The misses against Amendment 1's final predictions are in the table above.

## Note (2026-12-23): the public Common Voice table changed after this study

The table read here, `data/cues/commonvoice.speakers.v3.public.jsonl` with sha256 f1fb60b6…, is the one at commit 0f19a83. On 2026-12-23 its speaker ids were replaced, its accents removed and its lines reordered (`data/cues/README.md`); no measurement changed. The workflow now restores the original ids and line order on the runner, which gives the script the same reference rows. The results above stand; nothing was scored again.

Since 2026-12-24 that table is kept privately (`data/private_files.json`); the workflow fetches it from there.
