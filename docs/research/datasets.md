# Datasets for the gender model (M3) and the reference-voice map (M2)

Researched 2026-12-12 for `docs/plan.md` sections 2 and 3. This is a decision proposal with a plan. No data was downloaded except small metadata files (EARS `speaker_statistics.json` and `transcripts.json`, the LibriTTS-P annotation CSVs, the Palette of Transmasculine Voices ReadMe, the Common Voice release-statistics JSON). "Unverified" marks every claim I could not check against a primary source.

## Conclusion

| role                                                                          | datasets                                                                                                                                                                                                                                                    | licence                                                       |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Fit, with speaker-disjoint dev folds and one locked in-distribution test fold | LibriSpeech train-clean-360 + train-other-500 (+ dev/test subsets, see split); VCTK 0.92; Common Voice English (Scripted Speech, speakers with a self-reported female/feminine or male/masculine label)                                                     | CC BY 4.0; CC BY 4.0; CC0 plus Mozilla's download terms       |
| Whole held-out datasets (locked, untouched so far)                            | **EARS** (primary: the Rainbow Passage, self-reported gender, 107 speakers); **Speech Accent Archive** (second: about 2,100 speakers, many accents and recording set-ups)                                                                                   | CC BY-NC 4.0; CC BY-NC-SA 4.0                                 |
| Trans and non-binary checks (descriptive and directional, no accuracy claim)  | A Palette of Transmasculine Voices (20 speakers, self-described identity, Rainbow Passage); EARS non-binary and "prefer not to answer" speakers; Common Voice transgender, non-binary and intersex labels; optionally TMASC and the Versatile Voice Dataset | CC BY-NC-ND 3.0 US; as above; registration needed; unverified |
| Reference voices on the map (public clips)                                    | v1: LibriSpeech, VCTK, Common Voice speakers from the fit pool. After the EARS test is scored: EARS Rainbow Passage clips (same text as the user reads). Palette of Transmasculine Voices only with the owner's and the authors' agreement                  | CC BY 4.0; CC BY 4.0; CC0; CC BY-NC 4.0; CC BY-NC-ND 3.0 US   |
| Label audit only (no audio used)                                              | LibriTTS-P perceived-gender annotations                                                                                                                                                                                                                     | CC BY 4.0                                                     |
| Rejected                                                                      | LibriTTS-R audio, GLOBE, HiFi-TTS, MLS English, TIMIT, VoxCeleb, FLEURS, L2-ARCTIC (as fit), EdAcc, Queer Waves, MAGES, Gender Spectrum Speech Corpus                                                                                                       | reasons below                                                 |

The main points:

1. **LibriSpeech gender labels are not self-reported.** The corpus authors produced them with an inspection GUI while screening recordings (Panayotov et al. 2015, section 3.1: the application "made it possible to quickly produce gender information for the speakers"). They are an annotator's label, binary, and likely informed by listening. Against three LibriTTS-P listeners, 37 of 2,443 speakers (1.5%) have a label opposite to the listeners' majority (computation below).
2. **Common Voice is the only large open read-speech corpus with self-reported gender recorded on users' own devices.** It is the closest match to both the target label and the app's recording conditions. I recommend it goes into the fit, not the whole held-out slot, because each Common Voice speaker records on their own device, so a speaker-disjoint locked fold is already a device-disjoint test. The whole-dataset holdout then tests corpus shift on EARS (same passage as the app) and the Speech Accent Archive (accents, ages, set-ups). The rejected alternative (Common Voice as the whole held-out set) is discussed below; the owner can choose it instead.
3. **The LibriSpeech and VCTK speakers used in M0/M1 are fine for fitting but must not be in any locked gender test.** See "Influence of earlier use".
4. **No open dataset pairs trans or non-binary speakers' audio with listener ratings.** The available data (20 + 1 + a handful + 3 speakers) supports descriptive and directional checks only. It must not be used for fitting or tuning.

## Influence of earlier use (disclosure)

What the project has already touched (sources: `spikes/formants-real/results.md:1-3`, `bench/real/test_list.json`, `bench/real/test_list_v2.json`, `bench/PREREGISTRATION.md:13-14`, `bench/PREREGISTRATION_v2.md:9`, `crates/dsp/README.md:49-51`, `crates/align/DATA_LICENCES.md`, `crates/align/README.md:66-69`):

- VCTK: 80 of 110 speakers (M0 spike 40; M1 v1 test 30; M1 v2 test 10). LibriSpeech: test-clean 32, dev-clean 30, test-other 30 (92 speakers). These chose and scored the formant estimator, and the gender labels were used for within-sex ICC and sex-balanced draws.
- The shipped ARPA vowel norms (`data/arpa_norms_m1v2.json`), which define `s`, were fitted on the 72 M0 speakers (VCTK 40 + LibriSpeech test-clean 32).
- LibriSpeech train-clean-100 (251 speakers) trained the aligner, so alignment is in-sample there.
- FLEURS en_us test (120 sentences) was used for an aligner robustness check, without gender labels.
- This report: the LibriTTS-P label audit below read the labels and listener annotations of all 2,443 LibriTTS speakers. No model output was involved.

Judgement:

- These uses selected the **measurement**, not the gender model, so they do not bias a gender-model fit. All these speakers may be in the fit pool.
- They are **unfit for any locked gender test**, for three reasons:
  - the estimator, its settings and the CI inflation were chosen to be consistent on exactly these speakers, so their cues are probably cleaner than on new speakers;
  - the norms are centred on 72 of them;
  - their gender labels have been looked at in analyses.
    The effect is probably small, but it acts in the optimistic direction.
- LibriSpeech and VCTK could not be the "whole held-out dataset" anyway, because the plan fits on them. If the owner wanted to hold out VCTK instead, it would be disqualified: 80 of its 110 speakers are touched and the shipped norms come partly from it.
- Rule for the split: the 172 touched speakers (VCTK 80, LibriSpeech 92), the 251 train-clean-100 speakers, and any speaker whose labels I audited and found disputed (below) are not eligible for the locked in-distribution test fold.

## 1. Candidate datasets

Hours and speakers are as published; "unverified" where I could not open the primary page.

### Read English with transcripts, binary or wider gender labels

**LibriSpeech** (OpenSLR 12; Panayotov et al. 2015)

- Licence and clips: CC BY 4.0, so public clips are allowed with attribution ("LibriSpeech, Panayotov et al. 2015, CC BY 4.0", plus a note that it derives from LibriVox recordings, which are public domain).
- Size: 982 h, 2,484 speakers. By subset (hours, F/M speakers, from the paper's table):

  | subset          | hours | F   | M   |
  | --------------- | ----- | --- | --- |
  | train-clean-100 | 100.6 | 125 | 126 |
  | train-clean-360 | 363.6 | 439 | 482 |
  | train-other-500 | 496.7 | 564 | 602 |
  | dev-clean       | 5.4   | 20  | 20  |
  | test-clean      | 5.4   | 20  | 20  |
  | dev-other       | 5.3   | 16  | 17  |
  | test-other      | 5.1   | 17  | 16  |

  Per-speaker speech is capped at 25 to 30 min in train.

- Labels: `SPEAKERS.TXT` SEX F/M, produced by the corpus authors during screening (paper, section 3.1). Not self-reported. Gender-balanced by design.
- Recording: volunteers' home set-ups, mostly USB/condenser microphones. "Other" = higher WER.
- Accents: mostly North American; no accent field.
- Transcripts: yes.
- Access: direct download. Sizes: 6.3 GB / 23 GB / 30 GB for the train subsets; about 0.35 GB each for dev/test.
- Source: https://www.openslr.org/12/ ; https://www.danielpovey.com/files/2015_icassp_librispeech.pdf

**LibriTTS** (OpenSLR 60) and **LibriTTS-R** (OpenSLR 141; Koizumi et al. 2023)

- Licence: CC BY 4.0.
- Content: 585 h at 24 kHz from the same LibriSpeech speakers and splits, re-segmented at sentences.
- Labels: the same LibriSpeech SEX labels. The lead's note that LibriTTS-R has "cleaner per-speaker gender metadata" does not hold up: I found no separate gender source in LibriTTS-R.
- LibriTTS-R audio is resynthesised by the Miipher restoration model. The LibriTTS-P authors excluded speakers whose restoration failed, giving as an example "male speakers altered to sound female".
- Verdict: do not measure cues on LibriTTS-R. It is a neural resynthesis, and a failure changes exactly the cues we model. LibriTTS adds nothing over LibriSpeech for us, and using both double-counts speakers.
- Sources: https://www.openslr.org/141/ ; https://arxiv.org/html/2406.07969v1

**LibriTTS-P** (Kawamura et al., Interspeech 2024; github.com/line/LibriTTS-P)

- Licence: CC BY 4.0.
- Content: speaker prompts for 2,443 LibriTTS-R speakers from three professional annotators (files `df1_en.csv`, `df2_en.csv`, `df3_en.csv`), with graded words such as "very masculine", "slightly feminine" and "gender-neutral".
- These are listener judgements of the restored audio. The annotators' language background is unverified (the authors are at LINE/LY Corp.).
- Use: label audit, and a graded perceived-gender check on the LibriSpeech speakers that land in the locked test fold (see section 3).

**VCTK 0.92** (CSTR, Edinburgh, 2019)

- Licence and clips: CC BY 4.0, so public clips are allowed with attribution.
- Size: 110 speakers, about 44 h, about 400 short sentences each.
- Recording: a hemi-anechoic studio, two microphones (DPA 4035 omni = mic1; Sennheiser MKH 800 = mic2). The recording details are as described in the dataset README and are unverified this session (the DataShare page returned 403).
- Metadata: `speaker-info.txt` with AGE, GENDER, ACCENTS, REGION. Whether GENDER was self-reported on the participant form is not documented on the pages I could reach (unverified; probably a questionnaire).
- Accents: mostly British Isles, some others.
- Known issue: p315 has no text.
- Access: direct download (an 11 GB zip; HTTP ranges work, `spikes/formants-real/fetch.py`).
- Sources: https://datashare.ed.ac.uk/handle/10283/3443 ; https://www.tensorflow.org/datasets/catalog/vctk

**Common Voice English, Scripted Speech** (Mozilla; Ardila et al. 2020)

- Licence and clips: CC0. Public clips are allowed, with no attribution required; attribute anyway.
- Download terms: the download carries a contractual term, "You agree to not attempt to determine the identity of speakers". The current terms text on the Mozilla Data Collective (MDC) is unverified.
- Size: release 27.0 (2026-09-11), English: 3,796 h total, 2,827 h validated, 2,591,456 clips, 100,546 users. The full archive is 94.96 GB. Clips average 5.3 s, MP3.
- Gender: optional self-report in the contributor profile.
  - Since the March 2024 release the field is "Sex or Gender", with options female_feminine, male_masculine, intersex, transgender, non-binary and do_not_wish_to_say.
  - Share of English clips in 27.0: empty 38.9%, male_masculine 43.2%, female_feminine 17.8%, non-binary 0.03%, transgender 0.01%, intersex 0.01%, do_not_wish_to_say 0.08%.
  - That is roughly 780, 260 and 260 clips for the three small categories; speaker counts are unknown until `validated.tsv` is read.
  - An Interspeech 2026 audit reports 0% queer speakers in CV 22.0. That conflicts with the non-zero 27.0 shares, possibly through a different subset or version (unverified).
- Age: optional, by decade. Accent: optional, free text in recent releases.
- Whole-vowel study, 2026-12-22 (`prereg-live-vowels-3.md`, release 26.0): 1,180 speakers trained the labeller, and 30 F + 30 M speakers in no earlier live study were its phone confirm arm. The list is private (`lv3_speakers.txt`, release `cv-lv3`, vocalotl-data); later studies must exclude it.
- The same study used, listed in `bench/livevowel/w3_speakers.json`: LibriSpeech train-clean-360, 30 F + 30 M (59 of them also in the multi-day voice-quality study); Saarbrücken held vowels, 20 F + 20 M. 60 F + 60 M of train-other-500 are reserved and untouched.
- Recording: browser on the contributor's own device (phones, laptops). Each clip is validated by votes.
- Access: since October 2025 only through MDC. Steps:
  1. create an account;
  2. accept the dataset terms in the web UI (the API cannot accept them; it returns 403 until accepted);
  3. create an API key;
  4. download with a bearer token.
     Hugging Face mirrors carry a notice and are not a sanctioned source.
- Sources:
  - stats: https://github.com/common-voice/cv-dataset (`datasets/scripted-speech/cv-corpus-27.0-2026-09-11.json`)
  - gender change: https://www.mozillafoundation.org/en/blog/expanding-gender-options-on-common-voice ; https://discourse.mozilla.org/t/changes-to-optional-sex-or-gender-fields-for-voice-contributors/127022
  - MDC: https://datacollective.mozillafoundation.org/api-reference/docs ; https://huggingface.co/datasets/mozilla-foundation/common_voice_17_0

**EARS** (Richter et al., Interspeech 2024; github.com/facebookresearch/ears_dataset)

- Licence and clips: CC BY-NC 4.0, so public clips are allowed in a non-commercial app, with attribution and an indication of changes.
- Size: 107 speakers, about 100 h. Recorded at 48 kHz in an anechoic chamber.
- Gender (self-reported, `speaker_statistics.json`, counted here): female 60, male 43, non-binary / third gender 1, prefer not to answer 3.
- Other metadata: age bands from 18 to 75, ethnicity, height, weight, native language (97 American English).
- Content:
  - the **Rainbow Passage**, in 8 parts, each read in 7 styles: regular, fast, slow, loud, whisper, high pitch, low pitch;
  - sentences;
  - emotional speech;
  - free monologue.
- Transcripts: yes (`transcripts.json`).
- Access: direct download, per-speaker zips on GitHub releases. Total size unverified (my estimate is tens of GB).
- Untouched by this project so far.

**Speech Accent Archive** (Weinberger, George Mason University)

- Licence: CC BY-NC-SA 4.0 (the site; audEERING packaging v2.2.0).
- Size: 2,138 speakers, one reading each of the 69-word "Please call Stella" paragraph (16 to 107 s), 16.5 h in total.
- Metadata: sex (female/male), age, age of English onset, birthplace, native language (214 languages).
- Recording: varied, by many collectors. Equipment is unverified.
- Access: website (accent.gmu.edu) and an OSF copy (bulk-download terms unverified).
- Untouched so far.
- Sources: https://accent.gmu.edu/ ; https://audeering.github.io/datasets/datasets/speech-accent-archive.html

**L2-ARCTIC** (Zhao et al. 2018)

- Licence and size: CC BY-NC 4.0; 24 non-native speakers (6 L1s × 2 F + 2 M), 27 h.
- Access: a download form (name, e-mail, affiliation).
- Too small for fitting. Optional as an accent check.
- Source: https://psi.engr.tamu.edu/l2-arctic-corpus/

**HiFi-TTS** (OpenSLR 109; Bakhturina et al. 2021)

- Licence and size: CC BY 4.0; 10 LibriVox speakers, 292 h, 41 GB.
- Rejected: 10 speakers add almost nothing to a per-speaker density, and the speakers may overlap LibriSpeech readers (unverified).
- Source: https://www.openslr.org/109/

**GLOBE** (Wang et al. 2024, Hugging Face MushanW/GLOBE)

- Licence and size: CC0; 23,519 speakers, 535 h, 47.6 GB.
- It is Common Voice English after filtering and speech enhancement.
- Rejected: it contains the same people as Common Voice (a leakage risk in any split), and the enhancement changes the cues.
- Source: https://huggingface.co/datasets/MushanW/GLOBE

**TIMIT** (LDC93S1)

- Licensed by the LDC, for a fee (amount unverified); no redistribution.
- Size: 630 speakers, 8 US dialect regions, about 70% male.
- Rejected: the licence and cost are not compatible with open clips.
- It is also why VTR-Formants is unusable (plan, M0 results).

**FLEURS en_us** (Conneau et al. 2022)

- Licence: CC BY 4.0. Recorded on contributors' own devices.
- Gender field: male / female / other (source unverified). No speaker IDs; one study estimated about 29 English speakers by clustering.
- Rejected: too few speakers, no speaker IDs, and already used for the aligner check.

**MLS English, LibriHeavy, LibriLight** (LibriVox)

- Rejected: the same readers as LibriSpeech under other IDs, so speaker overlap cannot be ruled out cheaply.

**VoxCeleb 1/2**

- Interviews, no transcripts. The gender labels come from the identity pipeline, not self-report.
- Rejected.

### Datasets with trans or non-binary speakers and self-reported identity

**A Palette of Transmasculine Voices (PTMV)** (Dolquist & Munson 2023, Data Repository for the University of Minnesota (DRUM), doi:10.13020/0fas-n510)

- Licence and size: CC BY-NC-ND 3.0 US; 187 MB zip, open download.
- Speakers: 20 masculine-identifying, aged 23 to 67, from the Twin Cities. Identity is self-reported in write-in form, for example "Non-binary trans man", "Cis man", "Trans man on T for 5 months", "Masculine leaning non binary".
- Material: the Rainbow Passage, 6 CAPE-V sentences, and 27 new sentences (×3) with Praat TextGrids.
- Recording: AKG C420 head-mounted microphone, Marantz solid-state recorder.
- Consent: shared in a public archive for research. The stated intended use includes "clinical services to model different male-sounding voices". The ReadMe asks users not to contact participants or try to identify them.
- Listener ratings: rating studies are mentioned in the consent form. Whether per-speaker ratings are published is unverified (the Dolquist 2023 dissertation, ProQuest 30566736).
- Source: https://conservancy.umn.edu/items/288de9e7-57e2-4ada-a49b-31a0d8ae2cd7

**TMASC, Transmasculine Attitude and Speech Corpus** (Wong, Interspeech 2026, arXiv:2606.16351)

- Size: 196 questionnaire respondents and 66 recordings of "The North Wind and the Sun" (50 English, 16 German).
- Recording: participants' own devices, 2017. Identity is self-described.
- Access: OSF (https://osf.io/tg8bc/) behind user registration and a password. The licence for the data is not stated.
- Not checked: whether the audio can be downloaded.

**Versatile Voice Dataset** (Netzorg et al., Interspeech 2024, arXiv:2407.07235)

- Content: 3 trans-feminine voice teachers read the 6 CAPE-V sentences in 27 configurations (pitch × resonance × weight, each high/mid/low).
- Access: samples are on https://berkeley-speech-group.github.io/VersatileVoiceDataset. A full download and a licence are not stated (unverified).
- If obtainable, it is the best open test of whether predictions move in the right direction when pitch and resonance are trained.

**Mid-Atlantic Gender Expansive Speech (MAGES)**

- 14 trans and non-binary English speakers.
- Closed: access needs a meeting with the lead researcher (Sheppard et al., arXiv:2609.25491).

**Gender Spectrum Speech Corpus** (English and French, includes non-binary speakers)

- Not public.

**Common Voice**

- See above. Has a handful of transgender, non-binary and intersex labelled speakers.
- "Transgender" does not say which gender, so it cannot be mapped to a class.

**Casual Conversations v2** (Meta)

- Self-provided gender including trans and non-binary (1.44% queer per the audit).
- Recording: video of a scripted paragraph plus unscripted answers, in 7 countries.
- Licence: evaluation only, under a Meta licence (full text unverified).
- A possible later trans/non-binary test, if the owner accepts the licence; not needed for v1.

**Queer Waves**

- German podcasts. Out of scope (English only).

**EdAcc**

- CC BY-SA 4.0, free-text gender, but conversational video-call speech. Not read speech; skip for v1.
- Used 2026-12-22 for evaluation only, as the free-speech arm of the live resonance check (`prereg-live-vowels-phone-free.md`): Hugging Face `edinburghcstr/edacc` (open download, licence CC BY-SA 4.0 on its card), 121 speakers labelled female or male, about 40 h of transcribed Zoom conversations. Nothing is trained on it or redistributed, so share-alike reaches no project file.
- Used again 2026-12-22 for evaluation only (`prereg-live-vowels-2.md`, the same 20 explore speakers); left out of training because it is unsettled whether share-alike reaches model weights. 41 labelled speakers were unused then.
- **Used up 2026-12-23** (`prereg-live-vowels-3.md`, evaluation only): those 41 were the free-speech confirm arm of the whole-vowel study; 34 were scored, 7 had under 30 s or nothing that aligned. No labelled EdAcc speaker is left for a fresh test.

**AMI Meeting Corpus** (training data of the whole-vowel labeller)

- CC BY 4.0 (licence page read 2026-12-22); 100 h of meetings with individual headset microphones; 189 participants in `participants.xml` (66 F, 123 M); many non-native speakers. The site asks for a free registration.
- Used 2026-12-22 to train the whole-vowel labeller (`livevowel3.bin`, `prereg-live-vowels-3.md`): headset recordings of the train split, from the copy `edinburghcstr/ami`, with our MFA labels. So its train speakers cannot test that labeller; dev and test speakers are untouched.

**Fair-Speech** (Meta)

- 593 US paid speakers recording voice commands on their own devices; self-provided binary gender.
- Licence: "limited", evaluation only.
- A possible later device test; it needs an owner licence step.

**Sonos Voice Control Bias Assessment**

- 1,038 speakers recording commands, with self-reported demographics.
- Licence statements conflict (CC0 vs CC BY-NC); unverified. Optional.

## 2. Label validity

Target: "an ideal listener of self-reported gender". The class-conditional densities p(cues | g) should be those of people who say they are women and men.

Acceptable label sources, best first:

1. Self-report on a form, in the speaker's own words or chosen category: Common Voice, EARS, PTMV, TMASC, Speech Accent Archive (questionnaire "sex"; the wording may be sex rather than gender), VCTK (probably a form; unverified).
2. Annotator labels made while listening, as in LibriSpeech. These are perception proxies, not self-report. Their bias goes in a known direction: a speaker whose voice is atypical for their gender is more likely to get the "other" label. That truncates the overlap region (the 145 to 165 Hz zone that matters most to users) and makes the model overconfident there.
3. Labels inferred from names, faces or celebrity metadata (VoxCeleb). Not acceptable.

### LibriSpeech label audit (computed 2026-12-12)

Method:

- Data: `metadata_w_style_prompt_tags_v230922.csv` (gender per speaker), joined with `df1_en.csv` to `df3_en.csv`.
- Per annotator, femininity = +1/+2/+3 for "slightly/(plain)/very feminine" and −1/−2/−3 for masculine.
- The sign of the three-annotator sum is compared with the label.

Results:

- 2,443 annotated speakers (1,267 M, 1,176 F).
- The label disagrees with the annotators' majority for **37 speakers (1.5%)**; 3 more have a sum of 0.
- At least one annotator used "gender-neutral" for 240 speakers (9.8%).
- Many of the 37 are unanimous and strong, for example 288, 1401, 7117 and 8778 (labelled F, all three listeners say masculine), and 1688, 3989, 7105 and 7976 (labelled M, all feminine).
- 5 of the 37 (1688, 2078, 7105, 7976, 8188) are among the 92 LibriSpeech speakers the project already used in M0/M1.

Causes cannot be separated without listening:

- SEX errors;
- voices atypical for the speaker's gender;
- Miipher restoration changing the voice (the annotations were made on the LibriTTS-R audio).

Treat 1.5% as an upper bound on gross label noise. Earlier reports of LibriSpeech label errors: none found.

### Handling the label noise

- Do not hand-drop or relabel the disputed speakers. Using listener judgements to clean labels would turn a self-report target into a perception target.
- Fit with an explicit label-noise term instead: the observed label equals the true class with probability 1−ε, with ε per corpus, estimated in the dev folds. This is the standard noisy-label formulation (Frénay & Verleysen 2014, IEEE TNNLS, doi:10.1109/TNNLS.2013.2292894).
- Report a sensitivity fit that excludes the 37 speakers.
- Common Voice labels have their own errors:
  - one client_id can be several people on a shared device;
  - the profile can change between releases.
    Before any measurement: take each speaker's modal label and drop client_ids whose label changes between clips. Optionally (pre-registered) remove client_ids that a published speaker-verification model (for example ECAPA-TDNN trained on VoxCeleb) splits into more than one speaker at its published equal-error-rate operating point. The verifier never sees gender, so this does not bias the target.
- The perception tests (plan, evaluation item 2) and the LibriTTS-P listener scores test perception. The fit targets self-report. Both are reported; neither is tuned on.

### Trans and non-binary speakers

**Fitting:**

- The F and M class densities use only female_feminine/female/F and male_masculine/male/M labels.
- Speakers labelled non-binary, transgender, intersex, other, or "prefer not to say" are excluded from the class densities, but included in the all-speaker density used for the typicality and atypicality scores (plan section 2 and "Voice quality"). That density describes natural speech from everyone, not a gender.
- A trans woman who reports female_feminine is in the F class. That is correct for a self-report target.

**Evaluation:**

- There is no open audio with listener ratings for trans speakers, so there can be no accuracy claim.
- Pre-register directional and descriptive checks only:
  - VVD, if obtainable: within each speaker, P(female) rises with the pitch level and with the resonance level.
  - EARS high-pitch vs regular style: the median within-speaker change in P(female) is positive.
  - PTMV: the distribution of predictions and of the "less certain" flag. Report only aggregated over groups of at least 5 speakers; no per-speaker table that could single out a participant.
- None of these sets are used for any choice.

## 3. Split plan

Unit: the speaker (LibriSpeech/LibriTTS speaker ID, VCTK pNNN, Common Voice client_id, EARS pNNN, SAA speaker ID).

Freeze the split file (`data/splits/m3_speakers.json`, with seed and sha256) and commit it before any cue is extracted from the new data.

**Fit pool**

- LibriSpeech train-clean-360, train-other-500, dev-clean, dev-other, test-clean and test-other: up to 2,250 speakers.
- VCTK: 110 speakers.
- Common Voice English, release 27.0 (or the newest at freeze time): client_ids with a modal label of female_feminine or male_masculine and at least 60 s of validated speech. 60 s is about one Rainbow reading, the length at which M1 measured a smallest detectable change of about 3%.
- Excluded entirely: LibriSpeech train-clean-100 (the aligner trained on it).

**Locked in-distribution test fold**

- 15% of the eligible speakers of each corpus, stratified by label, drawn by a seeded hash of the speaker ID.
- Not eligible: the 172 touched speakers, and for LibriSpeech also the 40 disputed ones (the 37 plus 3 ties).
- Because each Common Voice speaker uses their own device, this fold is also the device-shift test.
- Its LibriSpeech part doubles as a graded perception check against the LibriTTS-P listener scores (Spearman correlation of P(female) with the femininity sum).

**Dev**

- The remaining 85%, in 5 speaker-disjoint folds stratified by corpus and label (grouped K-fold).
- Also a leave-one-corpus-out loop inside the fit pool, the dev-side rehearsal of the whole-dataset test.
- All model choices are made here: density family, mixture count, ε, cue ablations, the neural challenger's settings.

**Whole held-out (locked)**

- **EARS**: all 107 speakers, Rainbow Passage, regular style.
  - Primary analysis: the 103 F/M speakers.
  - Secondary, pre-registered: high-pitch and low-pitch styles; non-binary and "prefer not" speakers reported descriptively.
- **Speech Accent Archive**:
  - primary: English-L1 speakers;
  - secondary: per L1 family.

**Trans and non-binary checks:** PTMV, VVD and TMASC (if access is granted), EARS non-binary, Common Voice trans/non-binary/intersex (excluded from the fit, reported in aggregate).

**Perception re-runs** (plan, evaluation item 2): resynthesise base voices drawn from the locked in-distribution test fold, never from the fit or dev speakers.

**Future fresh tests:** client_ids that first appear in a Common Voice release after the freeze date are new speakers on new devices. Each later model change can be scored on the next release's new speakers. This is pre-registrable and costs nothing.

**Overlap control**

| risk                                                 | control                                                                                                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LibriSpeech vs LibriTTS / LibriTTS-R / LibriTTS-P    | Same speaker IDs. Use only one audio source (LibriSpeech) and key the annotations by LibriSpeech ID.                                                                   |
| LibriSpeech vs MLS, LibriHeavy, LibriLight, HiFi-TTS | All LibriVox. Not used.                                                                                                                                                |
| Common Voice vs GLOBE                                | Same people. GLOBE not used.                                                                                                                                           |
| Common Voice releases                                | Cumulative; client_ids are stable across releases. Split by client_id, never by clip or release.                                                                       |
| Common Voice: one person with several client_ids     | Before scoring, check fit-to-test speaker-embedding similarity with the same verifier at its published EER threshold, and drop flagged test speakers (pre-registered). |
| Any corpus vs EARS, SAA, PTMV                        | No known overlap. Run the same embedding check (cheap).                                                                                                                |

### Rejected alternative: Common Voice as the whole held-out dataset

This would make the external test the device test, with exactly matching self-reported labels. It is a valid option, and the owner may prefer it. I rank it second for three reasons:

- The fit would then contain no phone or browser recordings, so the class densities would carry only studio-level measurement noise, which would predictably make the model overconfident on users' devices.
- The fit would have almost no self-reported labels (110 VCTK speakers against about 2,250 annotator-labelled LibriSpeech speakers).
- The usual remedy, refitting on everything after the test, ships a model that no locked test has scored.

If chosen anyway, EARS and the Speech Accent Archive could join the fit and Common Voice would be scored once.

## 4. Balance and bias

Known skews:

- Common Voice English is male-heavy (43% vs 18% of clips with a label), young (twenties are the largest band) and US-heavy.
- LibriSpeech is balanced by gender, older, with no accent or age field.
- VCTK is British, young adults.
- EARS is mostly American English, 18 to 75.
- The Speech Accent Archive is mostly L2.

Weighting:

- Class prior: fix P(F) = P(M) = 0.5 in the posterior rather than learning it from the corpus mix, which is arbitrary. Score log loss class-balanced (each class weighted 0.5).
- Within each class: model a corpus (device and room) random effect on every cue (a hierarchical model) and predict for a new device by marginalising over it. That is the standard treatment of a new group in a multilevel model, and it widens the predictive density for unseen devices instead of hiding the shift.
- Age reweighting: v1 unweighted. Pre-register a sensitivity fit that post-stratifies the corpora with age metadata (Common Voice, VCTK) to equal adult age bands, and report the difference. No hand weights.

Per-group reporting (every locked test):

- Metrics: class-balanced log loss, Brier score, reliability diagram, 90% and 95% interval coverage.
- Groups: label class; corpus; age band; accent group (Common Voice accent text mapped to broad groups by a rule written before scoring; EARS and SAA native language); F0 band (below 145, 145 to 165, above 165 Hz); estimated SNR band.
- A 95% speaker-bootstrap CI for every group. Groups are reported whatever their size, with the CI showing the uncertainty.

## 5. Practical

**Sizes, streamed and never stored at once:**

| data                                          | size                                     |
| --------------------------------------------- | ---------------------------------------- |
| LibriSpeech train-clean-360 + train-other-500 | 53 GB                                    |
| LibriSpeech dev and test                      | 1.3 GB                                   |
| VCTK                                          | 11 GB (ranges)                           |
| Common Voice English 27.0                     | 95 GB                                    |
| EARS                                          | unverified, tens of GB, per-speaker zips |
| Speech Accent Archive                         | about 1 to 2 GB (estimate)               |
| PTMV                                          | 0.19 GB                                  |
| LibriTTS-P metadata                           | under 50 MB                              |

**GitHub Actions free runners (about 14 GB disk, 6 h per job, 4 vCPU):**

- Everything fits if each job streams an archive and keeps only cue tables:
  - LibriSpeech: `curl | tar` in stream mode. Each job of a matrix reads the whole archive but processes only the speakers whose hash falls in its shard. Downloading 30 GB takes minutes.
  - Common Voice: the same way, with the MDC presigned URL (valid 12 h per the API docs, unverified), stored as a repository secret.
  - EARS: one zip per speaker.
  - VCTK: HTTP ranges, as in the spike.
- Cap the speech used per speaker (for example 5 min). The M1 smallest detectable change is already about 2% at two readings, so more speech mostly costs compute. The cap is a compute choice, not a model choice: fix it before extraction and test its sensitivity on dev only.
- The neural challenger: wav2vec-class fine-tuning on CPU runners is slow. Use frozen speaker embeddings plus a small head on Actions. Fine-tuning would need a GPU, which is not available on free runners.

**Owner actions (exact steps):**

1. Common Voice:
   1. Create an account on https://datacollective.mozillafoundation.org.
   2. Open "Common Voice Scripted Speech 27.0 - English" (or the newest), read and accept its terms in the web UI.
      Update 2026-12-12: the Data Collective lists no full English release. We use the nine "MDC Curators" accent subsets of release 26.0 (CC0, validated clips, speaker-disjoint splits): American English (Female), American English (Male), British, South Asian, Australian, Scottish, Irish, Malaysian and Southern American English, about 30 GB together. The two American subsets keep only male_masculine and female_feminine speakers; the others apply no gender filter. Speakers are deduplicated by client_id across subsets before our own splits.
   3. In profile settings, create an API key.
   4. Run `gh secret set MDC_API_KEY -R vocalotl/vocalotl` and paste the key.
   5. Confirm that the terms allow automated download from CI and use in a public non-commercial app (unverified; read them while accepting).
2. Approve the non-commercial licences, consistent with the GTSinger decision of 2026-12-12:
   - EARS (CC BY-NC 4.0): test, then reference clips;
   - Speech Accent Archive (CC BY-NC-SA 4.0): test only, no clips;
   - PTMV (CC BY-NC-ND 3.0 US): checks only unless step 3 succeeds.
     Evaluation-only use trains nothing, so no model licence follows from SA or ND.
3. Optional, an e-mail from the owner (I must not contact people):
   - to Benjamin Munson (PTMV), asking whether unmodified Rainbow Passage files may play as reference voices in a free app, and whether the per-speaker listener ratings from the Dolquist rating studies are available;
   - to Robin Netzorg, for VVD access.
4. Optional: register on OSF for TMASC (https://osf.io/tg8bc/) and request access. Optional: L2-ARCTIC form; Meta licences for Fair-Speech and Casual Conversations v2 (later).

**Reference-voice clips (map):**

- Public clips are allowed from LibriSpeech (CC BY 4.0), VCTK (CC BY 4.0), Common Voice (CC0) and EARS (CC BY-NC 4.0, non-commercial).
- Show the corpus, the licence and the speaker ID, never names. LibriSpeech `SPEAKERS.TXT` contains LibriVox reader names; do not display them.
- Show the label as "self-reported" or "corpus label" according to its source.
- Do not use PTMV, TMASC or SAA clips without the steps above.
- Add EARS clips only after the EARS locked test has been scored, so that nobody inspects test speakers' map positions during development.

## Implementation plan (M2/M3, for implementers)

1. Write `data/README.md` sections for each dataset: URL, licence, fetch script, checksum. No audio in git.
2. Write and commit `data/splits/m3_speakers.json` as in section 3, including the excluded-speaker lists (VCTK 80, LibriSpeech 92, train-clean-100, the 40 disputed), seed and sha256, before any extraction. Common Voice is added when MDC access exists. Its rule (modal label, at least 60 s validated, no label changes) is applied from `validated.tsv` metadata only.
3. Add an Actions workflow `cues.yml`, a matrix by corpus and shard, that streams audio, aligns, measures the cues (frozen M1 estimator) and uploads per-speaker cue tables. A runner dispatches it and watches it with one background watcher.
4. Run the pre-registered dedup check (speaker embeddings, published EER threshold) across the fit, test and whole-held-out sets. Drop flagged test speakers and commit the list.
5. Fit the core model on the dev folds only:
   - the density family;
   - the corpus random effect;
   - ε per corpus;
   - cue ablations, including the voice-quality ablation already pre-registered in the plan.
     Then fit the neural challenger on the same folds.
6. Write `bench/PREREGISTRATION_m3.md`: metrics, groups, expected ranges, the directional trans/non-binary checks, and the age-reweighting sensitivity. Commit it.
7. Score once: the locked in-distribution fold (including the LibriTTS-P graded check), then EARS, then the SAA. Report as it comes out.
8. Build the reference-voice set from the fit-pool speakers (stratified over the map), with a licence and attribution manifest. After step 7, add EARS Rainbow clips.

## Not checked

- VCTK gender collection method, recording details and current page (the DataShare page returned 403).
- EARS total download size.
- Bulk-download terms of the Speech Accent Archive.
- The exact MDC terms text and whether CI download is permitted.
- The number of Common Voice English speakers with at least 60 s and a gender label.
- The CV 22.0 "0% queer" claim against the 27.0 shares.
- The LibriTTS-P annotators' language background.
- Whether the LibriTTS-P `gender` column equals LibriSpeech `SPEAKERS.TXT` (assumed).
- Downloadability of VVD and TMASC audio; PTMV listener ratings.
- Fair-Speech, Sonos and Casual Conversations v2 licence texts; FLEURS label source; the TIMIT fee.
- Overlap of HiFi-TTS and MLS readers with LibriSpeech.
- No audio was listened to; the 37 disputed LibriSpeech speakers were not auditioned.

## Sources

- Panayotov et al. 2015, LibriSpeech: https://www.danielpovey.com/files/2015_icassp_librispeech.pdf ; https://www.openslr.org/12/
- LibriTTS-R: https://www.openslr.org/141/ ; LibriTTS-P: https://arxiv.org/html/2406.07969v1 , https://github.com/line/LibriTTS-P
- VCTK: https://datashare.ed.ac.uk/handle/10283/3443 ; https://www.tensorflow.org/datasets/catalog/vctk
- Common Voice: https://github.com/common-voice/cv-dataset ; https://www.mozillafoundation.org/en/blog/expanding-gender-options-on-common-voice ; https://discourse.mozilla.org/t/changes-to-optional-sex-or-gender-fields-for-voice-contributors/127022 ; https://datacollective.mozillafoundation.org/api-reference/docs ; https://huggingface.co/datasets/mozilla-foundation/common_voice_17_0
- EARS: https://github.com/facebookresearch/ears_dataset (LICENSE, `speaker_statistics.json`, `transcripts.json`)
- Speech Accent Archive: https://accent.gmu.edu/ ; https://audeering.github.io/datasets/datasets/speech-accent-archive.html
- L2-ARCTIC: https://psi.engr.tamu.edu/l2-arctic-corpus/ ; HiFi-TTS: https://www.openslr.org/109/ ; GLOBE: https://huggingface.co/datasets/MushanW/GLOBE
- PTMV: https://conservancy.umn.edu/items/288de9e7-57e2-4ada-a49b-31a0d8ae2cd7 (doi:10.13020/0fas-n510; ReadMe.rtf)
- TMASC: https://arxiv.org/abs/2606.16351 ; https://osf.io/tg8bc/
- VVD / Speech After Gender: https://arxiv.org/abs/2407.07235 ; https://berkeley-speech-group.github.io/VersatileVoiceDataset
- Queer inclusion audit (CCV2, CV 22.0, EdAcc, Fairspeech, L2-ARCTIC, MAGES, PTMV): https://arxiv.org/abs/2609.25491
- Fair-Speech: https://ai.meta.com/datasets/speech-fairness-dataset/ , arXiv:2408.12734 ; Sonos VCBA: arXiv:2405.19342 ; Casual Conversations v2: https://ai.meta.com/datasets/casual-conversations-v2-dataset/
- EdAcc: https://groups.inf.ed.ac.uk/edacc/ ; FLEURS gender gaps (speaker estimate): arXiv:2402.17954
- Frénay & Verleysen 2014, classification with label noise: doi:10.1109/TNNLS.2013.2292894

## Locked human-labelled aligner test sets (added 2026-12-12)

The NLTK TIMIT sample and Hillenbrand et al. 1995 /hVd/ are LOCKED test sets of the aligner evaluation (`eval_human/`, plan in `docs/research/alignment-human-reference.md`, pre-registration `eval_human/PREREGISTRATION.md`). They are never used for fitting, tuning or selection of any model, and TIMIT is not a candidate for the gender model either (rejected above). Fetch and scoring code lives only in `eval_human/`; the training scripts reject their paths. Licences: `crates/align/DATA_LICENCES.md`.

## Common Voice Scripted Speech 28.0, English: terms, private copy and speaker survey (added 2026-12-22)

**Short answer.** 28.0 gives enough new speakers for the live studies: about 930 women and 3,050 men with a steady self-reported label and at least 10 validated clips who are in none of the nine 26.0 subsets. It cannot test one speaker on two devices: no column says anything about the device. Tools: `bench/cvsurvey/`, workflow `cv-survey.yml`.

### Terms (read 2026-12-22)

- Dataset page (https://mozilladatacollective.com/datasets/cmxnwz1m800fr07o0djeiyo91), licence "Creative Commons Zero v1.0 Universal (CC0-1.0)". "Forbidden Usage: It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets. It is forbidden to re-host or re-share this dataset." "Restrictions/Special Constraints: Do not use this dataset to clone or imitate any speaker's voice."
- Same page, "Intended Use": "This dataset is intended to be used for training and evaluating automatic speech recognition (ASR) models. It may also be used for applications relating to computer-aided language learning (CALL) and language or heritage revitalisation."
- Data Consumer Terms of Use (https://mozilladatacollective.com/terms/consumers, "Last Updated: October 28, 2026"), section 2(b), "you agree that you shall not": "(ix) copy, scrape, download or otherwise acquire any Dataset or portion thereof from the Platform for the purpose of (A) mirroring, duplicating or reproducing the Dataset in whole or in substantial part, or (B) hosting, storing or making the Dataset available on any platform, server or repository other than the Platform, except as expressly permitted under the applicable Data Consumer License for that Dataset, or (C) replicating a website or service that is similar or competitive to the Platform".
- The same terms, Appendix 1: "Data Consumer shall not, and shall not permit any third party to, bypass or attempt to bypass any security, technical, or access controls relating to the Dataset; scrape, mirror, or redistribute the Dataset; or otherwise misuse the Dataset."

**Owner's decision, 2026-12-22**, made after reading section 2(b)(ix): "The actual license permits storage. We are also not downloading for the purpose of storing it, we have a different purpose and happen to store it. Proceed." So a private copy for our own use is accepted for 28.0 and for the nine 26.0 subsets: the CC0-1.0 licence permits storage, and the purpose of the download is our voice research, with the private storage incidental to it. This is the owner's reading. Mozilla has not confirmed it.

Open: whether Mozilla reads the clauses the same way, and whether voice-measurement research falls under the page's "Intended Use". Nothing from the dataset is shared, and no clip is ever playable in the app.

### Private copy

Release `common-voice-scripted-speech-28-0-englis-3810486b` of the private repo `vocalotl/vocalotl-data`: 46 parts of at most 2,097,152,000 bytes, 95,207,380,545 bytes together, and `SHA256SUMS`. The whole-archive sha256 equals the checksum the Data Collective publishes (`908b059a...3604ac`). Store run 51120060019: one Data Collective download, 3 h 28 min (stalled uploads took most of it; later runs retry them). The download URL supports HTTP Range. Read back in full by run 51164903764: every part and the whole archive match (35 min).

### Survey (run 51164909503, tables only, no audio read)

Speaker counts are rounded to 10; "<10" is anything smaller. "Valid" counts validated clips. Hours are of validated clips, from `clip_durations.tsv`; the dataset page says 2,777 because it multiplies by the mean clip length.

All speakers, by self-reported label on any clip:

| label                      | speakers | valid ≥ 5 | ≥ 10   | ≥ 20   | ≥ 40  | valid clips | hours |
| -------------------------- | -------- | --------- | ------ | ------ | ----- | ----------- | ----- |
| female_feminine            | 5,620    | 3,890     | 2,910  | 1,970  | 1,180 | 316,600     | 469   |
| male_masculine             | 18,520   | 13,720    | 9,620  | 6,130  | 3,590 | 930,400     | 1,287 |
| another declared label     | 30       | <10       | <10    | <10    | <10   | 0           | 0     |
| none, or prefer not to say | 76,760   | 31,970    | 13,040 | 5,740  | 2,350 | 648,000     | 908   |
| conflicting                | <10      | <10       | <10    | <10    | <10   |             |       |
| all                        | 100,920  | 49,580    | 25,570 | 13,840 | 7,120 | 1,895,000   | 2,665 |

All speakers, by accent (the predefined choices; "own words" is other text, which is not printed):

| accent                  | speakers | valid ≥ 5 | ≥ 10   | ≥ 20  | ≥ 40  | hours |
| ----------------------- | -------- | --------- | ------ | ----- | ----- | ----- |
| none given              | 78,200   | 36,000    | 15,900 | 7,440 | 3,300 | 1,222 |
| United States           | 10,860   | 6,950     | 4,970  | 3,290 | 1,950 | 623   |
| England                 | 3,320    | 2,120     | 1,540  | 1,030 | 630   | 221   |
| India and South Asia    | 3,000    | 1,580     | 1,030  | 610   | 340   | 166   |
| Canada                  | 1,190    | 830       | 640    | 450   | 300   | 109   |
| other or own words      | 1,160    | 180       | 110    | 70    | 40    | 115   |
| Australia               | 920      | 650       | 500    | 350   | 210   | 79    |
| Southern Africa         | 440      | 260       | 180    | 120   | 70    | 26    |
| several                 | 310      | 90        | 60     | 40    | 30    | 10    |
| Scotland                | 260      | 150       | 120    | 90    | 50    | 32    |
| Ireland                 | 260      | 170       | 120    | 80    | 50    | 13    |
| New Zealand             | 220      | 150       | 110    | 80    | 50    | 21    |
| Philippines             | 190      | 110       | 80     | 60    | 40    | 8     |
| Hong Kong               | 180      | 90        | 60     | 30    | 20    | 6     |
| Malaysia                | 150      | 90        | 60     | 40    | 20    | 3     |
| Wales                   | 110      | 60        | 40     | 30    | 10    | 3     |
| Singapore               | 100      | 60        | 50     | 30    | 20    | 5     |
| West Indies and Bermuda | 70       | 40        | 20     | 10    | <10   | 1     |

All speakers, by age band:

| age        | speakers | valid ≥ 10 | ≥ 20  | hours |
| ---------- | -------- | ---------- | ----- | ----- |
| none given | 75,040   | 12,740     | 5,520 | 857   |
| teens      | 3,270    | 1,570      | 970   | 156   |
| twenties   | 11,610   | 5,520      | 3,560 | 666   |
| thirties   | 5,360    | 2,700      | 1,780 | 374   |
| forties    | 2,650    | 1,370      | 880   | 213   |
| fifties    | 1,590    | 900        | 600   | 133   |
| sixties    | 920      | 510        | 340   | 137   |
| seventies  | 370      | 200        | 130   | 22    |
| eighties   | 60       | 20         | 10    | 3     |
| nineties   | 10       | <10        | <10   | 0     |
| several    | 60       | 50         | 50    | 105   |

**Columns.** `validated`, `invalidated` and `other`: client_id, path, sentence_id, sentence, sentence_domain, up_votes, down_votes, age, gender, accents, variant, locale, segment. `clip_durations`: clip, duration[ms]. No column names the recording device, browser, microphone or date, and nothing shows that one speaker used two devices. Runs of clip numbers (our session rule) separate sessions, not devices.

**Ids are stable.** All 798,180 clip names of the nine 26.0 subsets are in 28.0, and all but about 20 clips have the same client_id. Of 14,440 older ids, fewer than 10 are gone; their clips are under another id. So a speaker counts as old if its id, or any of its clip names, is in a 26.0 subset. Ids in the committed Common Voice lists are excluded too (all of them are in 28.0).

**New speakers** (in no 26.0 subset): 86,490, of whom 17,500 have at least 10 validated clips. With the label rule of our adapter (the same label on every validated clip):

| label | speakers | valid ≥ 5 | ≥ 10      | ≥ 20      | ≥ 40  | hours | a session of ≥ 20 valid clips | ≥ 2 sessions of ≥ 12 |
| ----- | -------- | --------- | --------- | --------- | ----- | ----- | ----------------------------- | -------------------- |
| F     | 1,900    | 1,350     | **930**   | **590**   | 330   | 99    | 560                           | 80                   |
| M     | 6,680    | 4,670     | **3,050** | **1,860** | 1,070 | 315   | 1,780                         | 280                  |

- Another 820 new speakers gave a label on some clips only; the adapter drops them.
- Most new F and M speakers gave no accent (1,480 of 1,900 and 5,350 of 6,680). Those who did are mostly Canadian (190 F, 580 M) and Southern African (60 F, 200 M); the accents of the 26.0 subsets are used up. A study on new speakers cannot balance accents.
- One person can hold several client_ids, so "new" means a new id with no shared clip. The speaker-embedding check of section 3 is still needed before a locked draw.

### Recommendation

- **Next live breathiness round: use it.** About 560 new women and 1,780 new men have the session of at least 20 clips that `check3_pick.py` asks for; that round took 52 of each sex.
- **Live pitch: use it for fresh women**, which LibriSpeech has run out of. Common Voice clips are noisier and shorter, and have no reference F0, so the round must register its reference before drawing.
- **Cross-device weight: not usable.** It can show spread between sessions and between speakers, not one speaker on two devices. That needs a recording set made for it.
- **How a study draws.** In the job: read the tables (all before the first clip, in the first 340 MB, about 30 s), drop every old id and old clip name, apply the study's label and session rules, order by `sha256("<seed>:<hashed id>")`, take the first n. The seed and rule are in the pre-registration, so the list can be derived again and need not be stored or committed. Lists drawn from 28.0 must be excluded from later draws the same way, by re-deriving them. Drawn so far: live breathiness round 4 (seed `20261222:livebreath4`, 142 candidates per sex, `bench/livebreath4/draw28.py`; `prereg-live-breath4.md`); live breathiness round 5 (seed `20261223:livebreath5`, 180 candidates per sex, `bench/livebreath5/draw5.py`; `prereg-live-breath5.md`; its confirm noise is the ARTE database, Zenodo 2261633, CC BY 4.0, all twelve places).
- **Cost of a run.** No Data Collective download from the private copy. The clips sit in one gzip stream, so picking clips means reading all 46 parts once: 35 min to download and hash them in run 51164903764, plus unpacking (not timed; plan about an hour). Do that in one job that saves the chosen clips to a private release, as earlier studies did, and let parallel jobs read that. Without a private copy the same pass would cost one of the 7 downloads a day, for each job.
- **Before the first study:** `crates/pipeline/adapters/commonvoice.py` reads `train`, `dev`, `test` and `validated` together. In 28.0 the first three repeat rows of `validated`, so its clip caps and counts would be wrong. Read `validated.tsv` only. Frozen studies pin that file, so this needs a new version of it.
