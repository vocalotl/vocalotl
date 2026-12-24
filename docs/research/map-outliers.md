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

## Decisions

None of the rules reads the label or knows which voices are outliers.

| rule | state | voices it touches |
|---|---|---|
| A. Plot the gated pitch | live since e3947c4 | all; 33 move by more than 1 semitone |
| B. Choose the clip so that it sounds like its dot | live, by pitch only | 729 get another clip (37 %) |
| C. Leave out voices whose resonance is not settled | waits, see below | none so far |

**B** (`data/clips/select.py`, rules in `data/clips/README.md`): the clip rules of before, plus: 8 to 15 s, the clip's own gated pitch within 1 semitone of its dot, and every part in the reader's usual voice (speaker embedding at least 0.511, as in finding 4).

- **Chosen after seeing the results.** The rule first tested also asked for a resonance within 3 % of the dot. That gave no measurable gain (by Praat 95 % of clips are within 5 % either way, because 15 seconds hold too few vowels) and changed about 290 more clips, so it was dropped.
- 1,247 voices keep their clip. Every voice has a clip that passes, also the ten that still had a part in another voice under the rule first tested. 11 voices take a later choice because a part of a better one is in another voice. A few voices had no clip by these rules, because almost all their recordings are clipped or they are almost never voiced. For them up to 0.1 % clipped samples and under 2 s of voicing are allowed, and the pitch and voice conditions still hold.

| clips | before | now |
|---|---|---|
| pitch more than 1 semitone from the dot | 721 | 0 |
| more than 2 semitones | 241 | 0 |
| more than 3.8 semitones | 50 | 0 |
| typical distance (median) | 0.70 semitones | 0.44 semitones |
| a part in another voice | 17 | 0 |
| length, median (shortest) | 14.6 s (7.1 s) | 14.5 s (8.9 s) |

The clips were made in run 51480715955 (release `clips-v3`), the voice check in run 51464908798 (13,820 possible parts). Download size (95.5 and 91.7 MB) and loudness (median -18.4 and -18.0 LUFS) are as before.

The pitch in this table is the pipeline's own, which the rule itself uses. The independent trackers measured the clips of the rule first tested (more than 2 semitones off: from 216 to 23), not each of these.

**C waits.** The rule would leave out a voice (21, 1.1 %) when Praat differs by more than 3 SDs and the pipeline's own second estimate (`scale_m0avg`) moves at least half as far the same way. The second condition was added after seeing the results, and that estimate shares the pipeline's formant tracks. A third method has to break the tie. Before it is used on the map it would have to show:

1. **Independence:** no formant tracks from the pipeline or Praat, and no linear prediction, since both rest on it. For example the frequency warp that best fits a voice's vowel spectra to a common model.
2. **It is right where the answer is known:** on synthetic vowels and on resynthesised voices with a known scale, an error of at most 2.6 % (robust SD, the present gap between the two methods), also above 200 Hz, where both present methods are weakest.
3. **It is steady:** two halves of one voice's recordings agree within 2 % (robust SD), and its error does not follow pitch, noise or band limit (rank correlation within 0.1).
4. **It settles the case:** over all map voices it correlates with both methods at 0.9 or more. With limits and rule registered first, a voice is left out only when the third method sides with Praat against the pipeline by more than 3 of its own SDs. The same rule on ordinary voices has to give the false share, and nothing in it reads a label.

Data it needs: the audio of the same 24,875 utterances (`data/validation/map_outliers/sample.tsv.gz`; LibriSpeech and VCTK, on Actions) with their vowel times; synthetic vowels over a grid of pitch and scale; resynthesised dev voices with known shifts (Praat's uniform shift, as in `bench/m3/resynth`). Hand-measured formants would be the best truth, but the known sets are closed to this: Hillenbrand 1995 and the TIMIT sample are locked test sets, and VTR-Formants was found unusable. Nothing of this has been started.

**Everyone else stays where they are**, above all the outliers that hold up. Voices that overlap between labels are what the map is for. The cue tables, `exclusions.json`, the frozen gender model and its tables, and `data/heard/map_heard.v1.json` are unchanged.

**One existing rule conflicts with the principle.** 39 voices are missing from the map because LibriTTS-P listeners disagreed with the corpus label or were tied (rule R1, made for fitting the model). For the map that removes voices because of their label. They could return to the map without touching the model's data. They stay out for now; the owner decides.

## Limits

- Trackers and formant methods agreeing is not proof: Praat's formants also err at high pitch, and a disagreement does not say which side is wrong.
- 10 utterances per voice plus the clip (VCTK 24), not all the audio.
- The resonance line is fitted on these same voices, so an error both methods share is invisible.
- Embeddings and listener labels cannot confirm a label; they only failed to raise doubt. VCTK voices and some others have no listener annotation.
- "Real" means: no fault found by these checks. Nobody listened to the voices for this study.
