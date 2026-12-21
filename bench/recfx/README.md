# Recording problems and the app's measures

Code of `docs/research/prereg-recording-problems.md` (results: `docs/research/recording-problems-results.md`). No audio in the checkout.

- `speakers.py` → `speakers.json`: VCTK and LibriSpeech dev speakers, no locked-list speaker, explore / confirm.
- `takes.py`: clean takes (VCTK Rainbow sentences 006-011 with 0.5 s room tone; LibriSpeech 34 s of one chapter), 16 kHz.
- `degrade.py`: every problem at graded severities (noise, level, clipping, gate, noise-reduction fade, automatic gain, WebRTC processing, DeepFilterNet3 as the Voice Isolation stand-in, band limits, no pauses, truncation), manifest for `vocalotl-cues`.
- `score.py`: shifts against the reference take, P95 of |shift| with speaker bootstrap, categories against the app's change thresholds; `test_score.py` (synthetic lines, no audio).
- Workflow `.github/workflows/recording-problems.yml` (`set` = explore | confirm).

Local run (explore, one speaker): `fetch_vctk.py` (bench/livetrack) → `takes.py vctk ...` → `degrade.py WORK --deep-filter deep-filter-0.5.6` → `vocalotl-cues --manifest WORK/manifest.tsv --cmudict cmudict.dict --scale-method 2 --f0-track --out cues.jsonl` → `score.py WORK/conditions.json WORK/takes.json out.md cues.jsonl`.
