# M8 formative pilot: protocol (DRAFT, 2026-12-21)

Status: **draft for owner approval. Nobody recruited, nothing sent.** Plan: M8, "After Release 1" (research studies), M6 privacy. Consent text: `consent.md`. Optional measurement modules: `modules.md`; their pre-registration drafts: `prereg-pilot.md`.

## Aims

| #   | Aim                                                                                                                                | Gates                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Find usability problems across the whole workflow, on real phones and desktops                                                     | nothing (launch is gated by internal QA, `docs/qa/release-1-internal-qa.md`)                                                                                                  |
| 2   | Check that every goal works: feminine, masculine, androgynous or custom, **Explore with no label**, and people who **switch goal** | nothing                                                                                                                                                                       |
| 3   | Decide what may be said about training outcomes                                                                                    | **training-outcome claims**: none in the app, README or site until the pilot report exists, and then only what it shows (descriptive, "n of N"). Efficacy needs its own study |

Formative only: no pass mark, no comparison with other tools, no perception or gender verdict collected.

## Who and how many

|                      | Target                                                                                                             | Why                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Core (usability)     | **12** (stop at 8 if no new severity 3-4 problem in the last 3)                                                    | about 5 users find most frequent problems in one homogeneous group; 4 goal groups x 3 = 12 |
| Goal groups          | 3 each: feminine, masculine, androgynous/custom, Explore (no label)                                                | aim 2                                                                                      |
| Switchers            | at least 4 (1 per group), asked to change goal in week 2                                                           | aim 2                                                                                      |
| Devices (own device) | at least 4 iOS Safari, 4 Android Chrome, 3 desktop (2 browsers)                                                    | Android Chrome is still untried on a real device                                           |
| Modules (optional)   | 30 usable participants per module to change any app value (rule of earlier registrations); fewer: descriptive only | see `modules.md`                                                                           |

Adults (18+), read English aloud, any gender, any training stage. No gender, sex or medical question is required; the goal group is the participant's own choice.

## Schedule (per participant, 2 weeks)

| Day  | What                                                                        | Time                           |
| ---- | --------------------------------------------------------------------------- | ------------------------------ |
| 1    | Session 1 (moderated, video call or in person): consent, tasks T1-T5, T11   | 45 min                         |
| 2-13 | Own use; tasks T6-T8 at home; optional modules                              | 5-10 min a day, at most 5 days |
| 14   | Session 2 (moderated): T9-T10, debrief, export file sent by the participant | 30 min                         |

## Tasks

Observed: completed alone / with help / not; errors; ease 1-5; quotes. Problems rated severity 0-4.

| #   | Task                                                                          | M8 exit item                            |
| --- | ----------------------------------------------------------------------------- | --------------------------------------- |
| T1  | First visit; set a goal (or Explore, no label)                                | goals                                   |
| T2  | Sound check and first check-in (any passage)                                  | phones, noisy input                     |
| T3  | Say what the result shows; find "How this is measured"                        |                                         |
| T4  | Live pitch with your own range                                                |                                         |
| T5  | One drill                                                                     |                                         |
| T6  | Second check-in on another day; read Progress (incl. "Not compared")          |                                         |
| T7  | Switchers: change goal; say what changed                                      | goal switches                           |
| T8  | Perception estimate: find it, or hide it for good                             | model failure (too short or noisy take) |
| T9  | Private session; delete one recording                                         | deletion                                |
| T10 | Export measurements (audio only with that opt-in); then full reset (optional) | export/import                           |
| T11 | Deny the microphone, then recover                                             | denied permission                       |

(M8's "migration" item is dropped: no users yet, no migrations.)

## Separate from the product

- The app is unchanged: same public build, **no telemetry, no research flag, no upload**.
- Data leave the device only when the participant exports a file and sends it themself.
- Observer notes and questionnaires live outside the app and outside the repository.

## What is recorded, and where

| Data                       | Content                                                                                                                             | Who makes it            | Where                                             | Kept                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| Notes                      | task outcomes, errors, quotes (no name: code P01...)                                                                                | observer                | recipient's private research folder               | 12 months max                                          |
| Questionnaire              | goal group, device and browser, ease ratings, free text                                                                             | participant             | same                                              | 12 months max                                          |
| Export file (measurements) | sessions: date and time, passage, pitch, resonance, weight, breathiness, quality checks, browser user agent, microphone label, goal | participant, in the app | same                                              | 12 months max                                          |
| Raw audio (opt-in A)       | the check-in recordings (export with audio)                                                                                         | participant             | same, separate subfolder                          | deleted when the module analysis is done, 6 months max |
| Audio reuse (opt-in B)     | the same audio, kept for testing later methods                                                                                      | participant             | same                                              | 24 months max, then deleted                            |
| Contact (email)            | for scheduling only                                                                                                                 | participant             | recipient's mailbox, kept apart from the code key | deleted at the end of the pilot                        |

- Never in git, never public. Only aggregates go into `docs/`. No quote that could identify someone.
- No call or screen recording.
- Withdrawal: any time, no reason, by email; everything of theirs is deleted within 14 days. Published aggregates cannot be recalled.
- Anonymity is **never** promised: a voice can identify a person, and the export holds the device's user agent and microphone name.

## Report

`docs/pilot/results.md`: problems by severity and device, per-goal-group findings, switcher findings, module results (as registered). Fix severity 3-4 problems before any training-outcome statement.
