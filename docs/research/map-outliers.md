# Outlier voices on the map: misread, or real? (2026-12-23)

Question (owner): some female and male voices on the map lie far from the others with their label. Are their pitch or resonance misread?

**Mostly not: 49 of the 62 outliers hold up on every check, a share (79 %) close to that of ordinary voices (92 %).** The other 13 split over four causes, each with fewer than 10 voices: the map plotted ungated pitch, a resonance reading other methods do not support, a clip that does not sound like the plotted position, and a pitch the trackers do not settle. The faults are as real among ordinary voices, so the fixes below apply to all voices.

Exploratory. Dev folds only (LibriSpeech, VCTK); no locked fold, no Common Voice. Rules written first: `prereg-map-outliers.md`. No voice is named here.

## Voices

Outliers were picked by ad hoc lines, used for nothing else: F under 150 Hz or resonance under 100 %, M over 165 Hz or resonance over 103 %. 62 of 1,976 voices cross a line with the pitch the map showed; fewer than 10 of them no longer do with the gated pitch. Controls: 58 ordinary voices, same labels and corpora. All 1,976 voices were measured the same way: 24,875 utterances, 551,057 vowels, runs 51445071355 and 51456124140.

## Findings per cause

| cause | outliers (62) | controls (58) | all other voices (1,914) |
|---|---|---|---|
| none: real | 49 | 50 | 1,759 (92 %) |
| ungated pitch (fixed separately) | under 10 | - | - |
| pitch misread | under 10 | under 10 | 21 (1.1 %) |
| resonance misread | under 10 | under 10 | 38 (2.0 %) |
| clip mismatch | under 10 | under 10 | 100 (5.2 %) |
| more than one voice | none | none | under 10 |
| label doubt | none | none | none |

A voice can have several causes, so the last column adds up to more than 1,914.

1. **Ungated pitch.** The map plotted the pitch of all frames, while a user gets the speech-gated, hum-cleaned pitch. 33 voices differ by more than a semitone. On the same utterances the gated value is closer to the three independent trackers for 29 of the 33 (typical distance 0.5 semitones against 1.6). The largest errors, over an octave, were mains hum. The gated value is the right one to plot.
2. **Pitch otherwise.** With gated pitch no voice has an octave error or a floor lock. Half of all voices are within 0.35 semitones of the trackers, 95 % within 1.1. The 22 misreads of all voices are 1.7 to 3.5 semitones, almost all readings above the trackers; many of these voices seem to switch between two pitches. All but a few of the pitch outliers stay beyond their line with the trackers' value (19 of 23), and the rest stay close to it.
3. **Resonance.** Against Praat with its own best ceiling per vowel, the correlation over voices is 0.93 and the robust SD of the difference 2.6 %. 42 voices (2.1 %) differ by more than 3 SDs (about 8 %). The share is higher among outliers than among other voices, as expected when the most extreme readings are picked. For the same reason Praat puts the resonance outliers about 3 to 4 % nearer the middle on average, and only 11 of 37 beyond the line. They are lower or higher than usual for their label, but a little less than plotted. The disagreement is not linked to pitch, ceiling, alignment confidence, noise or band limit (rank correlations within 0.08).
4. **Clip.** The clip is about 15 seconds; the dot is about 20 minutes. By the trackers, 39 clips are more than 3.8 semitones from their dot and 216 more than 2. In 17 a part of the clip does not match the reader's own voice in the rest of the recordings (speaker embedding), which fits character voices. The published files match their source utterances (99 % within 0.3 semitones), so none is mixed up.
5. **Label or several speakers.** No outlier shows either. LibriTTS-P listeners agree with the corpus label for every annotated outlier.

## Proposal (nothing is changed yet)

None of these reads the label or knows which voices are outliers.

| rule | voices it touches | outliers among them |
|---|---|---|
| A. Plot the gated pitch | all; 33 move by more than 1 semitone | under 10 |
| B. Choose the clip so that it sounds like its dot | 1,037 get another clip (52 %) | 54 %, the same share |
| C. Leave out voices whose resonance is not settled | 21 (1.1 %) | under 10 |

- **B** (`data/validation/map_outliers/clip_rule.py`): the present clip rules, plus: the clip's own pitch within 1 semitone and its resonance within 3 % of the plotted values, at least 8 s. Checked with the independent trackers: clips more than 3.8 semitones off go from 39 to 0, more than 2 from 216 to 23, clips in a different voice from 17 to 10. Length stays at 14.5 s (median). **The resonance part did not help:** by Praat the clip's distance from its voice is unchanged (95 % within 5 %), because 15 seconds hold too few vowels. It can be dropped; 1,229 voices then keep their clip instead of 939. The clips still in a different voice need a next candidate, chosen by the embedding.
- **C**: leave a voice out when Praat differs by more than 3 SDs and the pipeline's own second estimate (`scale_m0avg`) moves at least half as far the same way. This second condition was added after seeing the results, and that estimate shares the pipeline's formant tracks, so C is the weakest of the three. It wants a third independent method first. Until then, keep the voices.
- **Everyone else stays where they are**, above all the outliers that hold up. Voices that overlap between labels are what the map is for.

What would change: A `app/scripts/prepare-data.mjs` (so `reference.json`); B `data/clips/selection.v2.json` as a new version, a new clips release, `clip` and `dur` in `reference.json`; C a new map-only list read by `prepare-data.mjs`, and the matching rows of `reference.json`.
What must not change: the cue tables, `exclusions.json` and the splits built from it, the frozen gender model and its tables, `data/heard/map_heard.v1.json` (already computed from gated pitch and looked up by key).

**One existing rule conflicts with the principle.** 39 voices are missing from the map because LibriTTS-P listeners disagreed with the corpus label or were tied (rule R1, made for fitting the model). For the map that removes voices because of their label. They could return to the map without touching the model's data.

## Limits

- Trackers and formant methods agreeing is not proof: Praat's formants also err at high pitch, and a disagreement does not say which side is wrong.
- 10 utterances per voice plus the clip (VCTK 24), not all the audio.
- The resonance line is fitted on these same voices, so an error both methods share is invisible.
- Embeddings and listener labels cannot confirm a label; they only failed to raise doubt. VCTK voices and some others have no listener annotation.
- "Real" means: no fault found by these checks. Nobody listened to the voices for this study.
