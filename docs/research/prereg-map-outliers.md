# Decision rules: outlier voices on the map (2026-12-23)

Written and committed before any audio of this study was measured. **Exploratory**: dev folds only, no locked fold, no Common Voice. What was seen before writing: the committed speaker tables (which voices are outliers, and their pooled values), and that the shipped map plots `f0_median_hz` (all frames) while the app measures a user with the speech-gated, hum-cleaned pitch (`f0g_median_hz`). That is counted as its own cause; everything else below is tested against the gated value.

## Voices

- Map voices: the 1,976 of `data/heard/map_heard.v1.json`. Every measurement is made for all of them.
- Outliers: ad hoc lines on the gated table values, used only to pick voices to look at, never in a rule. F: pitch under 150 Hz or resonance under 100 %; M: pitch over 165 Hz or resonance over 103 %.
- Controls: the same number of voices outside those lines, same label and corpus counts, lowest seeded hash.
- The voices whose shipped (ungated) pitch is more than 1 st from the gated one are checked as a third group.

## Audio

Each voice's clip parts, plus 10 further utterances (VCTK: 24, they are short) drawn by a seeded hash across chapters (`data/validation/map_outliers/select_audio.py`). The aligner of the pipeline gives vowels and pauses.

## Causes

1. **Pitch misread.** Three trackers of different families on the same audio: Praat autocorrelation, REAPER (epochs, normalised cross-correlation), SwiftF0 (neural). All 60 to 500 Hz; voiced frames inside aligned speech and above the 63.57 Hz limit of the pipeline are pooled. Reference = median of the three pooled medians. The reference is *settled* when at least two trackers are within 1 st of each other. Misread: settled, and the 95 % interval (utterances resampled) of plotted minus reference lies wholly outside +/-1 st. Subtypes: octave (10.5 to 13.5 st), floor lock (plotted under 75 Hz), other. Not settled: *pitch not measurable*.
2. **Resonance misread.** Praat Burg, 5 formants, ceilings 4000 to 7000 Hz in steps of 250 Hz; per voice and vowel the ceiling with the smallest var(ln F1) + var(ln F2) (Escudero et al. 2009), vowels with at least 5 tokens. ln s' = additive voice term of the medians ln F1 to F3 over voice and vowel (all map voices, no label), put on the pipeline's scale by one robust line over all voices. Misread: |ln s - ln s'| above both 0.05 and 3 robust SDs of that difference over all voices, and the 95 % interval excludes 0. *Possible misread*: 2 to 3 SDs and above 0.05. Reported beside it: the same per formant, against pitch, ceiling, alignment confidence, band limit and SNR.
3. **Clip mismatch.** The clip's own values (pipeline, utterance table; checked with the trackers on the published clip files) against the plotted ones. Mismatch: more than 3.8 st in pitch or 7.6 % in resonance, the project's registered limits for one take against another. Also reported at 2 st and 5 %. *Different voice in the clip*: speaker embedding (ECAPA) cosine of a clip part to the mean of the voice's other utterances under 0.511 (the threshold of `data/validation/README.md`).
4. **More than one voice, or label doubt.** More utterances under 0.511 than the binomial 99.9 % bound at a miss rate of 0.48 % (existing rule, new sample). Label doubt (never a reason to act; per-voice results are not published): no LibriTTS-P listener majority for the corpus label, and fewer than half of the 20 nearest voices by embedding share the label.
5. **Real:** none of 1 to 4. Stays as it is.

A voice may have several causes; the first in this order (ungated pitch before all) is its main one.

## What a proposal must satisfy

- It never reads the label, the heard-as result, or whether a voice is an outlier. It is run on all 1,976 voices, and the report says how many ordinary voices it touches.
- Order of preference: correct value from the same method the user gets; a better matching clip; exclusion only where the voice has no settled measurement or more than one speaker.
- Clip rule to be tried: among the clean runs allowed now, prefer one whose own pipeline values are close to the voice's plotted ones. Tolerances are chosen from the all-voices trade-off between match and clip length, without looking at the outliers.
- A misread found with another formant method shows disagreement, not which of the two is right; a value is corrected only if it can be recomputed by the shipped method, otherwise the voice is proposed for a stated measurement fault or kept.

Public text gives no count under 10 and names no voice.
