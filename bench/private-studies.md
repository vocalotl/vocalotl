# Studies that read private data

Artifacts and job logs of this repository are public. A study that reads private data (Common Voice, from `vocalotl-data`) shows no value of one speaker or take, and no count of under 10 speakers, direct or worked out.

- The scorer writes shares with `share()` of `bench/private_out.py`, and never prints its table.
- `python3 -I bench/private_out.py FILES` runs before every upload. It stops on unrounded values, rows and small counts, and prints only the hash of each file.
- `bench/test_private_out.py` (in CI) fails when a workflow reads private data and uploads without this check.

These older workflows do not have the check. **Do not run them again without it.**

| Workflow                                                                                                                                                               | Why it was left as it is                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `live-breath-check3.yml`, `live-breath-floor.yml`, `live-breath4.yml`, `live-breath5.yml`, `live-reso-gate.yml`, `live-reso2.yml`, `live-vowel3.yml`, `livepitch6.yml` | pinned by a finished study                             |
| `cv-m3b-test.yml`, `hum-flags.yml`, `live-vowel2-train.yml`, `live-vowel3-train.yml`                                                                                   | finished                                               |
| `cues-release.yml`, `extract-cues.yml`, `extract-embeddings.yml`                                                                                                       | they upload tables per speaker, of public corpora only |

Score files and logs that showed too much are kept in `vocalotl-data` (`study-scores/`, `study-logs/`); their public copies were deleted on 2026-12-24. The runs themselves stay.

## Files that are kept privately

The Common Voice splits, roster, band list, 30-speaker test list and speaker tables are private since 2026-12-24. `data/private_files.json` lists them with their hashes. A job that reads one has this step first, and never puts a file in an artifact, a cache or the log:

```yaml
- name: Private files back at their paths (data/private_files.json; runner only)
  env:
    GH_TOKEN: ${{ secrets.DATA_REPO_TOKEN }}
  run: python3 -I data/private_files.py restore
```

**Restore the files first.** These belong to finished studies and were left as they are, so they stop without the files:

| Workflow                 | Script that reads them                           |
| ------------------------ | ------------------------------------------------ |
| `live-breath-check3.yml` | `bench/livebreath/check3_pick.py`                |
| `live-breath-floor.yml`  | `bench/livebreath/floor_pick.py`                 |
| `live-reso-gate.yml`     | `bench/livevowel/pf_pick.py`                     |
| `live-vowel3.yml`        | `bench/livevowel/w3_pick.py` (with `rt_pick.py`) |

By hand, the same holds for `bench/m3` (dev and locked runs), `bench/mapheard/map_heard.py`, `bench/voice_quality_compare.py`, `bench/pitch_sdc_dev.py` and `bench/pitch_sdc_locked.py`.
