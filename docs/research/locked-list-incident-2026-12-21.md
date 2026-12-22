# Locked-list speakers read by dev studies: impact assessment (2026-12-21)

Found by an independent review of the device study (`vq-device-diagnosis.md`). Rule broken: dev studies must leave out every speaker named in a locked list under `bench/real/`. Nothing was deleted; the public artifacts named below stay as they are.

## Short answer

- **Touched:** two locked lists, both of the M1 formant benchmark: `bench/real/test_list.json` (M1 v1) and `bench/real/test_list_v2.json` (M1 v2). 55 LibriSpeech speakers and 40 VCTK speakers in all.
- **Both were scored once on 2026-12-12 and have no pending scoring.** No past score is invalidated: the reads came after the scoring and fed no M1 decision.
- **The two lists are spent.** They must never serve as a locked or held-out set again. That was already true: `datasets.md` puts these speakers in the M3 fit pool and bars them from every locked test, and `bench/real/m3b_dev_list.py` already uses the v1 list as dev data.
- **Not touched:** the M3b v3 lists (`m3b_test_list_v3.json`, `test_list_v3.json`, `m3b_test_list_v3_commonvoice.json`), the M3 locked `test` folds, EARS, the Speech Accent Archive, Common Voice fold 4 and every other pending locked set.

## Which studies read which locked speakers

Checked: every speaker picker under `bench/` and `.github/` that reads `data/splits/m3_speakers*.json` or a list in `bench/real/`.

| study (script) | corpus | locked lists it left out | locked-list speakers it read | where their values are now |
|---|---|---|---|---|
| Same-day bands, corpus B (`bench/vq_sameday/libri_halves.py`, run 50253685017) | LibriSpeech dev/test subsets | `m3b_test_list_v3.json` only | 55 of 131: 28 of the 30 in `test_list.json` (`libri_dev_clean`), 27 of the 30 in `test_list_v2.json` (`libri_test_other`) | public artifact `vq-sameday-librispeech`; aggregates in `vq-sameday-results.md` |
| Device study, channel simulation (same script, `vq-device.yml` run 50902380491) | the same takes | `m3b_test_list_v3.json` only | the same 55 of 131 | public artifact `vq-device-sim` (per-take cues); aggregates in `vq-device-diagnosis.md` §2 and `prereg-vq-device.md` |
| Same-day bands, corpus A, and the passage-shift study (`bench/passages/extract_vctk_texts.py`) | VCTK dev folds | none | 40 of 105: 30 VCTK of `test_list.json`, 10 of `test_list_v2.json` | committed `bench/vq_sameday/vctk_rainbow_takes.jsonl`; aggregates in `vq-sameday-results.md`, `passage-shift-results.md`, `extra-passages.md` |
| Resynthesis dev tool (`bench/m3/resynth/fetch_base.py`, `resynth-dev.yml`, dev mode of `resynth-locked.yml`) | LibriSpeech dev-clean | none | 3 of its 6 default base voices are on `test_list.json` | the tool's dev artifacts |

Not offenders (checked): `bench/livetrack/pick_speakers.py` and `bench/recfx/speakers.py` name only some of the files, but the files they skip hold no speaker of their corpus. Those are `test_list_v3.json` (the same 40 ids as `m3b_test_list_v3.json`) and the Common Voice list (no VCTK or LibriSpeech ids). `bench/livetrack/pick_round2.py`, `bench/live/pick_speakers.py`, `bench/livevq/*`, `bench/livevowel/pick.py`, `bench/vq_multiday/pick.py` and `bench/livepitch/pick_speakers2.py` exclude every list. `bench/livepitch/pick_speakers.py` excludes every `*test*.json`. `crates/pipeline/tools/cv_session_lists.py` handles the only Common Voice list.

By design, not a speaker study: the M3 fit (`bench/m3/data.py`), the reference rows of `bench/voice_quality_compare.py` and `bench/m3/resynth/make_reference.py` use all dev folds, which hold the spent M1 speakers. `datasets.md` puts these speakers in the fit pool, and their cue tables are already public (`data/cues/`).

## What the touched lists belong to

| list | study | registration | scored | pending? |
|---|---|---|---|---|
| `bench/real/test_list.json` (LibriSpeech dev-clean 30, VCTK 30) | M1 v1 formant/scale benchmark | `bench/PREREGISTRATION.md` | once, 2026-12-12 (`bench/RESULTS.md`) | no; dev data since M1 v2 (`bench/real/m3b_dev_list.py`) |
| `bench/real/test_list_v2.json` (LibriSpeech test-other 30, VCTK 10) | M1 v2 | `bench/PREREGISTRATION_v2.md` | once, 2026-12-12 (`bench/RESULTS_v2.md`) | no |

## Fix (2026-12-21)

- `bench/real/lists.py`, the one shared helper. It treats every JSON list in `bench/real/` as locked, except the declared dev list `m3b_dev_list.json`, so a new list counts as locked until someone declares it dev. The dev list is not excluded: it is a development list, and excluding it would leave 6 of 131 speakers.
- `libri_halves.py`, `extract_vctk_texts.py` and `fetch_base.py` now use the helper. `vq-device.yml` and `vq-sameday.yml` no longer pass a single list.
- Tests: `bench/real/test_lists.py`, run in `ci.yml`. It fails on the old code: the old `eligible()` read 55 locked-list speakers.
- The channel simulation was re-run on the 76 clean speakers (run 50921857109; its artifact holds no locked-list speaker, checked). Its numbers equal those of the first run restricted to the same 76 speakers and replace the device study's numbers (`vq-device-diagnosis.md`, section 8).
- The registered results of the same-day and passage-shift studies are not re-scored. Each has a dated note.
