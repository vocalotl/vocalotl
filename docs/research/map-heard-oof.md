# Heard-as on map voices, out of fold (2026-12-22)

Question (from `docs/design/map-heard.md`): the shipped perception model was fitted on the dev speakers that the map shows. Do their heard-as results change when the model has not seen the voice?

**Answer: hardly.** 1,965 of 1,976 voices (99.4 %) keep the same band. The share in their label's end band is unchanged (96.4 %).

## Method

- Voices: the 1,976 map voices (LibriSpeech 1,871, VCTK 105, dev folds), same rows and order as `reference.json`.
- Five refits of the frozen core model (`bench/m3`, same config, code and training set: LibriSpeech, VCTK and Common Voice dev folds), each without one dev fold of `data/splits/`. Each voice is scored by the refit without its fold. A refit on all five folds equals `frozen_params.json` exactly (largest difference 0), so only the left-out fold differs.
- Scored as `app/src/lib/m3.ts` scores a user: unknown device (offset 0 plus tau²), missing cues marginalised, same less-certain rule. The Python scorer matches the app's parity fixture. The /s/ cue is left out for the 15 band-limited voices (`data/validation/exclusions.json`), as in the fit.
- One-take range: pooled cues plus one session's cross-session error (Σ_e, frozen in `bench/map_dimensions_frozen.json`), 400 draws, 5th to 95th percentile band (rounded outward), less-certain draws left out. "In-sample" is the shipped model with the same draws.
- Locked folds were not read. Common Voice speakers are used only to fit, never scored or written.
- 134 map voices are also named in lists under `bench/real/` (the measurement-method benchmarks). They are in the model's fit pool and on the map by design (`locked-list-incident-2026-12-21.md`); the last group of the tables leaves them out.
- This is a description of dev voices, not a test of accuracy, so nothing was pre-registered. Labels are corpus metadata (LibriSpeech `SPEAKERS.TXT`, VCTK `speaker-info.txt`); only VCTK's can be read as self-reported, LibriSpeech's were assigned by the corpus authors.

Run: `python3 bench/mapheard/map_heard.py --cv-table PRIVATE.jsonl` (the private Common Voice table, `data/cues/README.md`; about 20 s; test `bench/mapheard/test_map_heard.py`, in CI). Per-voice out-of-fold results (band, less certain, range; CC BY 4.0 sources): `data/heard/map_heard.v1.json`. The app's map reads it (`app/scripts/prepare-data.mjs`).

## Results

### Band by corpus label

| result from all speech | F in-sample | F out-of-fold | M in-sample | M out-of-fold |
|---|---|---|---|---|
| Feminine | 926 | 926 | 1 | 1 |
| Leans feminine | 14 | 13 | 3 | 3 |
| Either way | 7 | 6 | 7 | 9 |
| Leans masculine | 5 | 5 | 22 | 20 |
| Masculine | 1 | 3 | 979 | 979 |
| Less certain | 7 | 7 | 4 | 4 |
| total | 960 | 960 | 1016 | 1016 |

### Shares

| voices | model | label's end band | label's side | other side | range reaches a middle band |
|---|---|---|---|---|---|
| all | in-sample | 96.4% (1905/1976) | 98.2% (1941/1976) | 0.5% (10/1976) | 19.5% (386/1976) |
| all | out-of-fold | 96.4% (1905/1976) | 98.1% (1938/1976) | 0.6% (12/1976) | 19.7% (389/1976) |
| F | in-sample | 96.5% (926/960) | 97.9% (940/960) | 0.6% (6/960) | 27.0% (259/960) |
| F | out-of-fold | 96.5% (926/960) | 97.8% (939/960) | 0.8% (8/960) | 27.0% (259/960) |
| M | in-sample | 96.4% (979/1016) | 98.5% (1001/1016) | 0.4% (4/1016) | 12.5% (127/1016) |
| M | out-of-fold | 96.4% (979/1016) | 98.3% (999/1016) | 0.4% (4/1016) | 12.8% (130/1016) |
| librispeech | in-sample | 96.4% (1803/1871) | 98.2% (1837/1871) | 0.5% (10/1871) | 19.1% (358/1871) |
| librispeech | out-of-fold | 96.4% (1803/1871) | 98.0% (1834/1871) | 0.6% (12/1871) | 19.3% (361/1871) |
| vctk | in-sample | 97.1% (102/105) | 99.0% (104/105) | 0.0% (0/105) | 26.7% (28/105) |
| vctk | out-of-fold | 97.1% (102/105) | 99.0% (104/105) | 0.0% (0/105) | 26.7% (28/105) |
| without bench/real list speakers | in-sample | 96.4% (1776/1842) | 98.2% (1809/1842) | 0.5% (9/1842) | 19.5% (359/1842) |
| without bench/real list speakers | out-of-fold | 96.4% (1776/1842) | 98.0% (1806/1842) | 0.6% (11/1842) | 19.5% (359/1842) |

### In-sample against out-of-fold

| voices | same band | same less-certain | same range | P(F) change mean / max |
|---|---|---|---|---|
| all | 99.4% (1965/1976) | 100.0% (1976/1976) | 97.7% (1930/1976) | 0.0012 / 0.219 |
| F | 99.5% (955/960) | 100.0% (960/960) | 96.4% (925/960) | 0.0015 / 0.219 |
| M | 99.4% (1010/1016) | 100.0% (1016/1016) | 98.9% (1005/1016) | 0.0009 / 0.076 |
| librispeech | 99.4% (1860/1871) | 100.0% (1871/1871) | 97.7% (1828/1871) | 0.0012 / 0.219 |
| vctk | 100.0% (105/105) | 100.0% (105/105) | 97.1% (102/105) | 0.0008 / 0.031 |
| without bench/real list speakers | 99.4% (1831/1842) | 100.0% (1842/1842) | 97.8% (1801/1842) | 0.0012 / 0.219 |

### Out-of-fold one-take range width in bands

| label | 1 | 2 | 3 | 4 | 5 | none |
|---|---|---|---|---|---|---|
| F | 699 | 96 | 55 | 50 | 58 | 2 |
| M | 886 | 53 | 35 | 23 | 19 | 0 |
