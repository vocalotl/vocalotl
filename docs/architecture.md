# Architecture: one source for every number

Status: accepted 2026-12-23; steps 1 to 7 of the build plan are done, and "Today" is the state before them. It says where each number the app shows comes from, and what stops a second copy.

## Today

The app shows two kinds of voices: yours, measured in the browser, and 1,976 map voices, measured in a batch and stored in tables. Both go through the same measuring code. After that they part:

- Each script and module picks its fields from the result by hand, about ten times over. The map picked an old pitch field while the model picked the current one. That was the map bug.
- Old tables (v1, v2, v21) lie beside the current one (v3) and are still read by some scripts.
- Rules for leaving a value out live in the model's code only. A new reader of the tables does not know them.
- Limits, presets and evidence figures are typed where they are shown.

## Target

```text
 corpora ──> crates/pipeline ──> data/cues/*.v3 (raw)     data/splits, exclusions,
                                      │                   corrections, clips, heard
                                      │  data/measures.py        │
 data/measures.json ──────────────────┤  (field, blanks)         │
   │                                  └──> data/reference/build.py <──┘
   │                                              │
   │        results files ──> data/evidence/build.py
   │                                              │
   │                            data/app/*.json (generated, committed)
   │                                              │
   │   bench/m3 (frozen) ──> m3_model.json        │ prepare-data: copy, no logic
   │                                  │           │
   └──────────> app/src/lib/measures.ts <─────────┘
                      │
 microphone ──> dsp.wasm ──> Cues ──> usable values ──> cards, goals, progress,
                                                        map, Heard as
```

Four layers. Each reads only the one before it:

1. **Measure**: `crates/`. Knows nothing of labels, limits or screens.
2. **Reference**: `data/`. Turns raw tables into the few files the app reads.
3. **Model**: `bench/m3`, frozen. Ships as `bench/m3/m3_model.json`, unchanged.
4. **Show**: `app/`. Reads `data/app/`, `data/measures.json`, the model file and the built crates. Nothing else. What it draws comes from the primitives of `app/src/design` ([components](design/components.md)).

## The one place for each thing

| Thing                                                                            | Its place                                                                    | Everything else                                               |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------- |
| A measurement: id, table field, app field, unit, decimals, least evidence, noise | `data/measures.json` (by hand)                                               | read through `data/measures.py` and `app/src/lib/measures.ts` |
| Its name, icon and help text                                                     | `app/src/lib/measures.ts`                                                    | `perception.ts` and `goal.ts` look them up                    |
| When a value is left out                                                         | `blank` rule in `data/measures.json`; `heardUse` and `resonanceOf` for yours | `measures.py` for map voices, `quality.ts` for yours          |
| Map voices, all seven measurements                                               | `data/app/voices.json` (generated)                                           | map, list, near voices, comparison sets, strips               |
| Curves of the female and male voices, their axes and medians                     | `data/app/shapes.json` (generated; no group under 10 voices)                 | map panel                                                     |
| A corrected value or a voice taken off the map                                   | `data/reference/corrections.json` (by hand, each with a reason)              | read by `build.py` only                                       |
| Heard as of map voices                                                           | `data/reference/heard.json` (from `map_heard.py`)                            | joined by `build.py`                                          |
| Pitch and resonance presets, one take's error                                    | `data/app/constants.json` (generated)                                        | Live screens, `heard.ts`                                      |
| Limits of the recording check                                                    | `crates/dsp/src/checks.rs`                                                   | `thresholds.json`, as the level meter does now                |
| Evidence figures                                                                 | the results files                                                            | `data/app/evidence.json` (generated), all accuracy pages      |
| Words for Heard as ("Ambiguous")                                                 | `app/src/lib/heard.ts`                                                       | -                                                             |

`exclusions.json` stays as it is: it was an input of the frozen model. Map outliers go into `corrections.json`.

A noise limit comes from a study whose result is a document. Its entry in `measures.json` names that document and quotes the line; a test finds the line and the number in it.

## Rules

| Rule                                                 | Enforced by                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The scripts read the same values as the frozen model | test: `measures.py` against the frozen `bench/m3/features.py`, every map voice, all seven, blanks included                                                                                                                                                                                                                                              |
| The app and the batch measure the same thing         | test: one recording, clean and with hum, through `dsp.wasm` and through `crates/pipeline`; all seven agree within stated limits (`app/src/lib/m3cues.test.ts`, there already). It takes its field names from `measures.json`                                                                                                                            |
| Generated files are current                          | `build.py --check` in CI: rebuild and compare bytes                                                                                                                                                                                                                                                                                                     |
| Heard as belongs to the values shown                 | `heard.json` holds a hash of its inputs; `build.py` stops if it differs                                                                                                                                                                                                                                                                                 |
| Files have the expected shape                        | `parseVoices` and `parseAnalysis`: exact keys, equal lengths, finite numbers; empty only where the measurement allows it. Run in tests on the built files, and in the app when loading                                                                                                                                                                  |
| The app reads no raw data                            | `data/check_layers.py` in CI: files under `app/` may name only the paths of layer 4, and no raw field names                                                                                                                                                                                                                                             |
| No new hand-made field picks                         | same script: raw field names outside `measures.*`, crates and the listed finished studies fail                                                                                                                                                                                                                                                          |
| No typed copies of limits and presets                | same script: in the script and template parts of `app/src` (no styles, no tests) it looks for the current noise limits and recording-check limits, and for two values of one preset set within three lines, as numbers and in text. Very common numbers are not looked for. If it needs more than a few exceptions, it is dropped and review takes over |
| Frozen files stay                                    | `bench/test_pins.py`: every pin that matches today must still match; the ones that had moved on are listed in it. Finished studies are history: not edited, not read by the app                                                                                                                                                                         |

Every exception of these two checks names one file and says why; one that has nothing left to except fails. Test rows of the split are skipped before their values are read, as now.

**The app aligns differently from the batch, on purpose.** A person's reading needs the aligner's robust word graph (skips, repeats, other sounds); the pipeline aligns strictly when every word is known. With one alignment for both, the two paths agree to rounding. As used, measured on 55 public development readings (VCTK and LibriSpeech, `.github/workflows/app-pipeline-takes.yml`, `bench/apppipeline`; absolute differences in the model's units, as a share of one take's error):

| Measurement | Median | Worst | Readings over a tenth |
| ----------- | ------ | ----- | --------------------- |
| `f0_med`    | 0.007  | 0.045 | 0                     |
| `f0_p90`    | 0.003  | 0.062 | 0                     |
| `f0_sd`     | 0.005  | 0.37  | 1                     |
| `ln_s`      | 0.04   | 0.43  | 16                    |
| `f2n`       | 0.000  | 0.78  | 17                    |
| `ln_speak`  | 0.000  | 0.68  | 9                     |
| `vdisp`     | 0.006  | 1.38  | 13 (of 44)            |

The typical reading differs by little; single readings differ by up to 1.4 times one take's error. The robust graph stays.

## Would it have stopped the bug?

| Bug                                                     | Stopped by                                                                                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Map drawn from the old pitch                            | The app cannot name the raw field (layers). `measures.json` with the old field fails against the frozen model code                                                                   |
| The app's measuring moves on, the table stays           | The same-recording test, once it and the map take their field names from the same place. It was there when the map bug began and could not see it, since the map named its own field |
| "s" of low-passed voices shown on the map               | The value is empty in `voices.json`; a test checks each blanked voice. TypeScript makes a screen handle the empty case                                                               |
| "s" or resonance of your recording used though rejected | Heard as and the map panel ask `heardUse`; everything that places or ranks by resonance asks `resonanceOf`                                                                           |
| A limit copied by hand                                  | The copy equals the current value on the day it is made, so the value search finds it. The first draft searched for a number with a unit and would have missed `[95, 145, 170, 230]` |
| A voice corrected, its Heard as not                     | The hash in `heard.json`                                                                                                                                                             |

What it does not catch: a wrong sentence without a number, typed evidence figures, and very common numbers (such as 2 or 20) typed again. Those stay with review.

## Deletes and the cloud

With Google Drive on, a browser and Drive hold the same items: sessions, recordings and the goal. Two rules decide everything:

- **Nothing disappears, here or in Drive, unless the person deleted that thing.** Something missing or unreadable is unknown, never deleted.
- **What the person deleted goes everywhere the dialog says, its file in Drive included, and never comes back by itself.**

**A list of Drive may start work, but never justifies removing anything.** A list can be out of date. Before a step that cannot be undone, `sync.ts` asks Drive for that very file by its id and looks at the item here again in the same transaction that changes it. Not found by its id means gone; missing from a list means unknown.

The two rules hold without comparing clocks, because of what is never changed:

- **An item keeps its content for life.** An import adds a new item with a new id, which names the one it came from (`origin`). Only the goal changes; it counts its edits.
- **A recording has an id of its own**, and its file in Drive names its session. The first recording of a session has the session's id. So an import can give a session its deleted recording back, under a new id that no old delete speaks of. A copy becomes one with its original by going on under that id together with its recording: no recording has to be dropped for it. Deleting a session deletes every recording that belongs to it, under whichever id it was sent.
- **Every file in Drive names its store**, the file `store.json` that stands for this folder until “Delete everything”. What arrives after its store is gone belongs to nobody and is erased.
- **A delete is an id that is never used again.** The browser keeps the ids (store `gone`; for the goal, `gone` beside it) and Drive has one mark for each. Marks are only ever added, except by “Delete everything”. The order in which devices hear of them does not matter.
- **Drive erases for real.** The file itself is first changed to say that it goes, then the mark is written, then the file is deleted. A device that stops in between is finished by the next sync of any device.

| The person                             | In Drive                                                 | On other devices                                                      | Way back                       |
| -------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------ |
| deletes a session                      | mark `deleted`; session and its recordings erased        | removed                                                               | import a backup                |
| deletes a recording                    | mark `deleted`; recording erased                         | recording removed, session stays                                      | import a backup                |
| removes the goal                       | mark `deleted`; goal erased                              | removed; another goal stays                                           | set or import one              |
| imports a backup                       | nothing until Move                                       | nothing until Move                                                    |                                |
| “Delete recordings” on this device     | nothing                                                  | nothing                                                               | play or download it from Drive |
| “Delete” in the Drive list, one or all | mark `removed` for that file; it is erased               | copies stay; links to a recording that is gone go                     | Move, on a device that has it  |
| “Delete everything”, Drive connected   | every file erased, marks and foreign files too           | copies stay, nothing is sent until they sign in again and choose Move | import a backup                |
| “Delete everything”, signed out        | nothing now; earlier deletes still reach it at a sign-in | nothing                                                               | Drive, at the next sign-in     |

What an import brings back is on that device only, and in Drive again after Move. When it is the same as a session still in Drive, it becomes one with it (mark `copy`). When both have a recording and these do not sound the same, both stay, in a session each. Recordings are compared by their SHA-256, which Drive has for stored files; where it gives none, the file is read.

What a sync does with one session or recording. `plan.ts` computes this from what is here and one fresh list of Drive, without side effects; `sync.ts` does the steps, lists again and repeats until none is left. Every step is done at most once in a sync, so an old list cannot make it go round in circles; what is left waits for the next sync.

| Here                | Drive: nothing                            | Drive: the item                                   | Drive: mark `deleted`   | Drive: mark `removed`, no file |
| ------------------- | ----------------------------------------- | ------------------------------------------------- | ----------------------- | ------------------------------ |
| nothing             | nothing                                   | get the session; a recording only as a link       | remember the id         | nothing                        |
| a damaged row       | nothing                                   | get the session; keep the recording stored here   | remove                  | nothing                        |
| the item            | send, if chosen; the session goes first   | compare once; then only Drive keeps the recording | remove, remember the id | stays; sent again after Move   |
| its id under `gone` | mark, if this Drive knew it; else nothing | mark, erase                                       | nothing                 | mark, if this Drive knew it    |

“Chosen for Drive” means saved while Drive was the place, or Move. An item of one Google account does not go to a second by itself. A delete waits for each Drive that knew the item.

An item that was in Drive and is gone there without any mark stays here and is not sent again by itself; Move offers it.

**A goal** belongs in Drive like everything saved with Drive as the place, so one set before the first sign-in goes up at that sign-in. When a device and Drive hold different goals, or both changed the same one, the one in Drive stays and the device shows its notice that a goal changed on two devices, until the person dismisses it.

**“Delete everything”** is saved in this browser before anything else (`wiping`). Then one file in Drive, `store.json`, is changed to say that the store is closing.

- The request certainly did not take effect (offline before it was sent, or refused): the note is taken back, and nothing was deleted.
- Otherwise it goes on, also when no answer came: this browser is emptied, then Drive, `store.json` last. Any device that sees the store closing can finish that.
- It is complete only when Drive, asked by id, no longer has `store.json`, after a list that showed it closing and nothing else beside it. Until then the app says that Drive is not empty yet, and the next sync goes on. A page that was closed half way goes on when the app opens; what was saved after the person confirmed stays.

Then the access is revoked. A device whose Drive was emptied cannot tell this from another account: it stops, keeps its copies, and says so. Nothing of what was waiting there is sent any more, unless the person chooses Move.

**Google's side**, checked 2026-12-25. [`files.delete`](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/delete) “permanently deletes a file owned by the user without moving it to the trash”, and [files in the application data folder cannot be trashed](https://developers.google.com/workspace/drive/api/guides/appdata). Writing over a file would not erase it: [older versions are typically kept for 30 days](https://developers.google.com/workspace/drive/api/guides/manage-revisions). So content is deleted as a file, never overwritten. Only the goal is overwritten, and its older versions may stay for that time while its file exists. The pages do not say whether deleting a file also ends its older versions at once, nor how long Google's own backups last.

Known limits:

- Drive has no compare-and-swap. A device lets go of its recording only after it has compared the uploaded file, and it asks for that file last of all. If another device takes the recording out of Drive in the moment between that answer and the removal, the recording is gone, as if it had been taken out just after. In the same way, of two changes to a goal within one request the later one stays.
- An original deleted on an offline device also deletes a restored copy that has since become one with it. The same holds the other way round. The delete was made of that item, and there is no trustworthy clock to order the two. The backup file still has it.
- “Delete everything” erases the marks too. A device that had not yet heard of an earlier single delete keeps that item, and sends it only if the person chooses Move.
- After “Delete everything” elsewhere, sessions on other devices still link to recordings that were only in Drive; playing one fails. An import can attach them again.
- One unfinished “Delete everything” is remembered. Whoever loses the answer, signs in to another account and deletes everything there too has to repeat it for the first account.
- An old list delays things to a later sync. While lists lag for long, “Delete everything” says that Drive is not empty yet although only `store.json` is left. A browser that joins on a list from before a “Delete everything” may send its items once more; they are erased when the store is found gone.
- “Delete” for all recordings in Drive takes the ones the list shows at that moment.
- When emptying this browser itself failed and is made up for later, a goal set in between goes too: it has no date to tell it apart.
- The ids of deleted items stay, in the browser and as marks in Drive, until “Delete everything”. A signed-out “Delete everything” keeps those that a Drive has yet to hear of.
- A goal file in Drive that cannot be read is downloaded again at every sync.

`driverandom.test.ts` runs random sequences of actions, devices, accounts, cut-offs, failures, closed pages and old lists on the real code. It checks the two rules by content, and that what the app said was true; `SEEDS`, `FROM`, `STEPS` and `PART` make it longer or pick a part. `deletes.test.ts` has one test for each known way to break the rules, and `plan.test.ts` tests the plan alone.

### To check with a real Google account

The tests use a stand-in for Drive. Google's pages do not say how fast a list follows a change, so this needs a test account with made-up sessions, before Drive is offered to anyone:

1. **List lag.** Upload a file to the application data folder and list at once, then every second. Do the same after changing its `appProperties` and after deleting it. Write down how long the old state shows. More than about ten seconds means that syncs often end with work left (`MAX_WAITS`, `MAX_LISTS` in `sync.ts`).
2. **By id.** In the same moments, ask for the file by its id. It has to show the new state at once: every irreversible step relies on that.
3. **Paging.** Put 250 small files in the folder and list with `pageSize=100` (the app asks for 1000). Delete some and add some between two pages. All that were not touched have to appear.
4. **Checksums.** Ask for `sha256Checksum` right after a small upload and after a resumable one of 6 MB. Note whether it is there, and whether it equals the file's.
5. **Ids.** Create a file with an id that was generated before, delete it, and create one with the same id. The app never does the second; the answer shows whether a late retry could bring a file back.
6. **Lost answer.** On two devices with a few sessions, choose “Delete everything” and cut the network right after the first `PATCH`. The app has to be empty and say that Drive is not. Connect again: the folder has to be empty after the next sync.
7. **Two devices.** Record on one, then on the other; delete a session, a recording, and take one out of Drive; sync both. Then “Delete everything” on one while the other uploads a long recording. Nothing may be left in Drive.

## What goes

- `prepare-data.mjs`: all field picking. `reference.json` columns `lo` and `hi`, which nothing reads.
- Names, units and limits in `perception.ts`, `goal.ts`, `change.ts` and `voicequality.ts`; both typed preset lists in Live; the typed figures of `perceptionEvidence.ts`, `PerceptionEvidence.svelte` and `ClaimsHow.svelte`.
- The field picks in `map_heard.py`, and `heard.ts` reading a file in `bench/`.
- Optional fields in `Cues` that exist only for old saved results.
- The tables no code read, v2 and v21 with their stats files: 19.2 MB, removed in step 7.
- The v1 tables, 7.6 MB, removed in step 7 once the clips were chosen from the current values, with the finished checks that read them. Commit `65d232f` has all of them.

## Saved sessions

**Decided by the owner: old saved results need not be kept.** Step 5 parses strictly. There is no conversion and no code for old results, and optional fields that exist only for them go. A result that no longer parses is refused with the existing "damaged" message. Nothing is deleted by itself: the owner deletes what is refused, and it can be recorded again.

Results saved after 2026-12-21 15:40 (UTC) are complete and are kept. Older ones are refused: they lack what the recording check rejects, and the oldest also lack measurements or have the old pitch and resonance. Four fields that are no measurement came later and may be absent: the counts of "s" sounds and of different vowels, the positions of the words found, and the band check's speech spectrum (`app/src/lib/parseSaved.ts`).

A damaged result is in no list, chart or export. Settings says so under Delete, and "Delete everything" removes it with the rest; a single one cannot be picked.

## Build plan

Each step leaves main working and is released.

| Step                    | Does                                                                                                                     | Tests                                                                                                 | Risk                                                                         | Touches                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1. Measurements         | `measures.json`, `.py`, `.ts`; names, units and noise looked up                                                          | against the frozen features; quoted lines; every shown text as before, but the wrong ones named below | low                                                                          | `data/measures.*`, `measures.ts`, `perception.ts`, `goal.ts`, `change.ts`, `voicequality.ts`                                 |
| 2. Reference data       | `build.py`, `corrections.json` (empty), `voices.json`, `constants.json`, hash in `heard.json`; copy only in prepare-data | old and new `reference.json` equal in every kept column; `--check`; blanked voices                    | medium: every map screen reads it                                            | `data/reference`, `data/app`, `prepare-data.mjs`, `reference.ts`, `heard.ts`, `map_heard.py`, `pages.yml`, Live preset files |
| 3. Checked input        | `parseAnalysis`; the same-recording test takes its fields from `measures.json`                                           | a result with a missing or renamed field is refused; the test must fail with the ungated field        | low                                                                          | `dsp.ts`, `m3cues.test.ts`                                                                                                   |
| 4. Evidence             | `data/evidence/build.py`, `evidence.json`; accuracy pages read it                                                        | rebuild; every figure on the present page as before                                                   | low                                                                          | `data/evidence`, the evidence and accuracy components                                                                        |
| 5. Your unusable values | `heardUse()`; Heard as and the map panel take what it allows; strict parsing, nothing for old saved results              | every limit; the range of each case; a damaged saved result                                           | medium: changes results on narrow microphones, needs the rule from the study | `quality.ts`, `perception.ts`, `voicePanel.ts`, `parseSaved.ts`, `storage.ts`, `drive/validate.ts`                           |
| 6. Fences               | `check_layers.py`, `test_pins.py`                                                                                        | each rule on a planted example of its bug                                                             | low                                                                          | new files, `ci.yml`                                                                                                          |
| 7. Clear out            | delete what is listed above; correct the documents that name old tables                                                  | full CI; clips unchanged unless the outlier work changes them                                         | low                                                                          | `data/cues`, `data/clips`, `data/validation`, documents                                                                      |

Order: 1 first. Then 2, 3 and 4 side by side; they share no file but the lists of checks in `ci.yml`. 5 after 1 and 3. 6 after 2 and 4, as it fences what they made; its `test_pins.py` can come at any time. 7 last.

Other work:

- **"Ambiguous"** changes words in `heard.ts` only, so it should land before step 2.
- **Map outliers** fill `corrections.json` after step 2. Rules stay label-blind; each entry gives the reason and the study. `map_heard.py` and `build.py` take their voices from one function, corrections included, so a correction means one new run of `map_heard.py`. That run needs the private Common Voice table. A new clip choice goes into the clip selection as now.
- **All seven measurements on the map** needs step 2 and must not start before it.
- **Accuracy pages** are built on step 4.

## Decided

1. **Heard as on a poor recording.** The studies are `docs/research/band-heard-results.md` and, for the range, `docs/research/prereg-heard-factors.md`. The rules were **decided after the results** (2026-12-24) and after an independent review of them. They are built in step 5.

   | Recording                                  | Heard as uses       | What the study says                                                                                              |
   | ------------------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
   | band end under 5 kHz                       | no estimate         | the same                                                                                                         |
   | band end from 5 to under 7 kHz             | all but "s"         | not settled. The model was itself trained with "s" left out under 7 kHz                                          |
   | band end from 7 kHz                        | all seven           | the shift is 0; the registered class was 5 to 8 kHz as a whole and is not settled                                |
   | 15 to 20 dB, at least 20 vowels            | all seven           | **departs from the registered rule**, which gives no estimate                                                    |
   | 10 to 19 vowels, at least 20 dB            | all seven           | **departs from the registered rule**, which gives no estimate                                                    |
   | 15 to 20 dB **and** 10 to 19 vowels        | no estimate         | the review: 89 % of men inside the range, under the limit                                                        |
   | 15 to 20 dB **and** a band end under 7 kHz | no estimate         | not measured                                                                                                     |
   | 11 to 15 dB, or under 10 vowels            | no estimate         | the same                                                                                                         |
   | band could not be checked                  | all seven, as today | not the same as "fine", but the new check did not hold (`docs/research/band-check-results.md`), so today's stays |

   - **Corrected:** an earlier text here said that Heard as must not use what the page rejects, and that it uses all seven or gives no estimate. Neither is true any more. The page rejects resonance at 15 to 20 dB and with 10 to 19 vowels for judging **change**, where a small error matters. Heard as weighs seven measurements, and every limit on the estimate itself holds there. From 5 to 7 kHz it uses six.
   - **In code:** `heardUse` in `app/src/lib/quality.ts`. A value on a limit belongs to the better side (15 dB still gives an estimate, 20 dB is good). A band end from 5 to under 7 kHz **with** 10 to 19 vowels was not measured either and gives no estimate ("Few vowels").
   - **Noise and vowels are tested apart.** `assessRecording` names noise first, which hides that a take also has few vowels.
   - **Elsewhere.** Placement by pitch and resonance, near voices, goals and Progress use pitch (never left out) and resonance (`resonanceOf`, its own rule in `docs/design/bad-recordings.md`); only the "s" rule reaches them, in the map panel.
   - **The range follows the case.** It is computed from the measurements used, with a wider error for a poorer recording: `range_factors` in `data/app/constants.json`, generated from the study's result files. It holds 90 % of the person's **next takes**, so the text says "other recordings", not only "your usual result". Good 1.00, 5 to 7 kHz 1.05, 15 to 20 dB 1.05, 10 to 19 vowels 1.30. The map uses the factor of a good take, so its values stay as they are.

2. **Pitch presets** are generated in step 2: the current middle 80 % of each group, to the nearest 5 Hz. Masculine 95 to 145, Androgynous 145 to 175, Feminine 175 to 230.
3. **Text.** Vowel spread needs 3 vowels, and shows no noise figure under the 5 it was tested with. The noise clause for "s" goes. "Pitch variation" is the one name. No measured value changes.
4. **Old saved results** are refused, not converted; see above.
5. **v2 and v21 tables** go in step 7, after a check that no workflow that can still be run, and no test, needs them.
6. **The 39 voices left off the map** stay off for now. LibriTTS-P listeners disagreed with their corpus label or were tied (`docs/research/map-outliers.md`).
