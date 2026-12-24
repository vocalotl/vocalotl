# Studies that read private data

Artifacts and job logs of this repository are public. A study that reads private data (Common Voice, from `vocalotl-data`) shows no value of one speaker or take, and no count of under 10 speakers, direct or worked out.

- The scorer writes shares with `share()` of `bench/private_out.py`, and never prints its table.
- `python3 -I bench/private_out.py FILES` runs before every upload. It stops on unrounded values, rows and small counts, and prints only the hash of each file.
- `bench/test_private_out.py` (in CI) fails when a workflow reads private data and uploads without this check.

These older workflows do not have the check. **Do not run them again without it.**

| Workflow                                                                                                                                                               | Why it was left as it is                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `live-breath-check3.yml`, `live-breath-floor.yml`, `live-breath4.yml`, `live-breath5.yml`, `live-reso-gate.yml`, `live-reso2.yml`, `live-vowel3.yml`, `livepitch6.yml` | pinned by a finished study                                                                 |
| `cv-m3b-test.yml`, `hum-flags.yml`, `live-vowel2-train.yml`, `live-vowel3-train.yml`                                                                                   | finished                                                                                   |
| `cues-release.yml`, `extract-cues.yml`, `extract-embeddings.yml`                                                                                                       | they upload tables per speaker: public corpora, and the approved public Common Voice table |

Score files and logs that showed too much are kept in `vocalotl-data` (`study-scores/`, `study-logs/`); their public copies were deleted on 2026-12-24. The runs themselves stay.
