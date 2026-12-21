# Why weight and breathiness failed the comparison with other voices, and what could fix it

Date 2026-12-21. Question from the owner: "I'm skeptical that the recording device has SUCH a strong impact to make vocal weight unmeasurable across devices. Research more thoroughly into a solution for this." Earlier result: `voice-quality-comparison-results.md` (Common Voice sessions; within-sex ICC 0.35–0.66 against 0.70; all four measures failed). Pre-registration that follows from this: `prereg-vq-device.md`. Dev data only; nothing of a locked set was read. Aggregates only.

## Short answer

- **The device is not the main reason one reading fails.** Most of the session-to-session spread in Common Voice is random take-to-take variation (sentences, short clips, day, a formant ceiling that changes between takes, a pitch that changes between takes). Pairs of sessions on the same native sample rate (a proxy for the same device) spread almost as much as pairs with a change, and the reading's spread does not depend on how low the voice is.
- **The device mostly adds a fixed offset.** On the same sound field, an iPhone and an iPad differ by 0.6–2.3 dB in H1\*-H2\* (DAPS; the literature says 0.8–1.7 dB), nearly constant over speakers. That is not huge in absolute terms, but it is **about the size of the differences between voices of one sex** (1.5–2.8 dB on one studio microphone). Simulated channels show where it gets large: a low-frequency cut between H1 and H2 (high-pass at 120–160 Hz: −3 to −6 dB in men, −0.5 to −1.3 dB in women), a distant or bass-light set-up (far more), while a ±6 dB treble tilt or MP3 at 32–64 kbit/s moves H1\*-H2\* by under 0.4 dB SD. CPPS is hardly touched by a microphone's frequency response, but room, distance, noise and lossy coding move it by 0.4–9 dB.
- **Averaging takes is the fix that works on the random part**: the mean of 3 sessions passes the registered ICC criterion on explore for H1\*-H2\* (F 0.79 [0.70, 0.86], M 0.83 [0.77, 0.87]), H1\*-A3\* and CPPS (F 0.82, M 0.85). No single-take reading passes, and the clever estimators tried (a low-frequency roll-off fit, F0-normalised H1\*-H2\*) made it worse.
- **What averaging cannot fix is the device offset**, and no blind method recovers it from voiced speech (a cut below H2 leaves its trace only in H1 itself). On explore, the registered device criterion (offset at most half a between-speaker SD) fails for every measure. So weight is measurable across devices to within about ±2 dB, which is enough to tell clearly heavy from clearly light voices but not to rank voices of one sex finely.
- **No unused held-out set exists** for confirmation (every Common Voice speaker of the nine subsets is in explored dev folds or a locked list). Confirmation needs an owner decision (below).

## 1. Decomposing the spread

### H1\*-H2\*: standard deviations in dB, one reading per take

| source | data | F | M |
|---|---|---|---|
| same sitting, other sentences (measurement + text) | LibriSpeech dev, two 34 s halves of one chapter (`vq-sameday-results.md`) | 0.97 | 0.83 |
| other day (chapter), mostly the same home microphone | LibriSpeech train, chapters as days (`vq-multiday-results.md` data) | 1.94 | 2.16 |
| other session, own consumer device, MP3, 12 short clips | Common Voice dev, sessions, new pass | 2.33 | 4.05 |
| ... of which pairs on the same native rate / with a rate change | Common Voice dev | 2.44 / 1.90 (n 99 / 10) | 3.56 / 4.20 (n 260 / 40) |
| ... of which pairs with pitch change < 1 st / ≥ 1 st | Common Voice dev | 2.53 / 2.18 | 2.82 / 4.47 |
| ... by session F0 < 110 / 110–150 / ≥ 150 Hz | Common Voice dev | – / 2.22 / 2.41 | 3.91 / 3.52 / 3.58 |
| between speakers, one studio microphone | VCTK v3 table | 1.51 | 2.77 |
| between speakers, each on their own home microphone | LibriSpeech v3 table | 3.38 | 4.10 |
| between speakers, each on their own consumer device | Common Voice dev (ANOVA) | 2.64 | 5.14 |

(Within-session rows: within-speaker SD = RMS of the session difference / √2. Rows of one study use that study's take length; Common Voice takes are 12 clips with 0.5 s gaps, about 34 s of speech.)

Reading of the table:
1. **Women.** Common Voice's cross-session spread (2.3 dB) is close to LibriSpeech's day-to-day spread on one home microphone (1.9 dB). The device adds little. The ICC fails because the voices differ little: 2.6 dB between speakers in Common Voice, 1.5 dB on one studio microphone. A single reading cannot place a woman among other women when days move it by 2 dB and voices differ by 1.5–2.6 dB.
2. **Men.** The cross-session spread is larger (4.0 dB). Most of the excess is pitch: sessions within 1 st of each other spread 2.8 dB (as LibriSpeech's days, 2.2), sessions ≥ 1 st apart 4.5 dB. A device change (rate-change proxy, n 40) adds some (4.2 against 3.6 dB; same-rate ICC 0.72, rate-change ICC 0.36). How low the voice is does not matter (3.9 dB below 110 Hz, 3.5 at 110–150 Hz), so a high-pass that changes between sessions is not the main within-speaker cause.
3. **The between-speaker spread in men is inflated by devices.** It is 5.1 dB in Common Voice against 2.8 (VCTK) and 4.1 (LibriSpeech); the Common Voice distribution has a long low tail (10th percentile −8.1 dB against −3.5 in LibriSpeech; mean −0.2 against +1.3 and +1.7) and a steeper fall with lower F0 (0.65 dB per semitone against 0.24). That is the signature of a low-frequency cut that stays with a speaker's device: H1 at about 100 Hz is attenuated, H2 at 200 Hz much less. In Common Voice that offset is counted as "speaker", so a session ICC over-states comparability for men; for women the between spread is not inflated.
4. **Measurement factors inside a take** (Common Voice dev, same split): fewer than 300 corrected frames: within SD 2.51 vs 1.85 dB (F), 3.87 vs 3.39 (M); a formant ceiling that changes between sessions: 2.56 vs 1.75 (F), 3.89 vs 3.54 (M). SNR has no consistent effect; creak is too rare to matter.

### CPPS (vowels)

Within SD: LibriSpeech same sitting 0.60 (F) / 0.79 (M), other chapter 0.93 / 1.06, Common Voice other session 0.87 / 1.04 dB; same-rate pairs 0.82 / 1.03, rate-change pairs 1.21 / 1.22 (n 10 / 50). Between speakers: Common Voice 1.10 / 1.40, LibriSpeech 1.57 / 1.66, VCTK 1.13 / 1.47. So for CPPS the cross-session spread in Common Voice is the same as a day-to-day spread on one microphone; the corpus **level**, not the spread, is what differs (Common Voice 1.5–3.5 between-speaker SD below LibriSpeech and VCTK; MP3 at low bit rate and noise explain the direction, see the simulation).

## 2. Channel simulation (LibriSpeech dev, same take through each channel)

Run `vq-device.yml` (sim job), 131 dev speakers (70 F, 61 M), one 34 s take each, 13 conditions, the app's pipeline with every weight frame; `bench/vq_device/sim.py`, scored by `bench/vq_device/channel.py`. "ratio" = SD of the shift / between-speaker SD of the clean takes in that sex.

| channel | H1\*-H2\* F: mean / SD (ratio) | H1\*-H2\* M: mean / SD (ratio) | CPPS F: mean / SD | CPPS M: mean / SD |
|---|---|---|---|---|
| MP3 64 kbit/s, 48 kHz | +0.06 / 0.34 (0.12) | −0.09 / 0.29 (0.07) | −0.40 / 0.29 | −0.38 / 0.24 |
| MP3 32 kbit/s, 32 kHz | +0.12 / 0.39 (0.14) | −0.06 / 0.40 (0.10) | −1.42 / 0.67 | −1.79 / 0.59 |
| high-pass 80 Hz (2nd order) | −0.07 / 0.19 | −1.05 / 0.51 | +0.04 / 0.10 | +0.03 / 0.09 |
| high-pass 120 Hz | −0.48 / 0.36 | −3.11 / 1.16 (0.30) | +0.15 / 0.15 | +0.11 / 0.11 |
| high-pass 160 Hz | −1.25 / 0.75 | −5.58 / 1.50 (0.38) | +0.23 / 0.18 | +0.16 / 0.12 |
| high-pass 200 Hz | −2.46 / 1.24 | −7.51 / 1.53 (0.39) | +0.28 / 0.21 | +0.20 / 0.13 |
| treble shelf ±6 dB at 2 kHz | ∓0.24 / 0.35–0.42 | −0.14…−0.03 / 0.29–0.33 | ±0.01 / 0.03 | ±0.01 / 0.05 |
| bass shelf −6 dB at 300 Hz | −2.62 / 0.89 | −1.83 / 0.63 | +0.08 / 0.04 | +0.07 / 0.04 |
| "phone": high-pass 150 + treble +4 dB + MP3 64k | −1.05 / 0.75 (0.27) | −4.92 / 1.53 (0.39) | −0.20 / 0.36 | −0.25 / 0.31 |

Between-speaker SD of the clean takes: H1\*-H2\* 2.82 (F) / 3.94 (M); CPPS 2.00 / 1.95.

- Every channel acts mainly as an **offset** (mean shift) with a small spread around it (SD 0.2–1.5 dB): it would cancel against the same device's own baseline, and it shifts the user against other voices.
- The offset depends on the low-frequency response at H1 (and so on F0): harmless above H1, large when the cut sits between H1 and H2.
- H1\*-A3\* moves with any tilt (±2.4–3.0 dB for a ±6 dB treble shelf), so it is the most device-sensitive; H2\*-H4\* barely moves, but the voices differ little in it.
- CPPS is robust to the microphone's response and sensitive to lossy coding and noise (`recording-problems-results.md`). The app records uncompressed audio, so MP3 does not apply to the user; it does apply to the Common Voice reference.

## 3. Real devices on the same speech (DAPS)

DAPS (Mysore 2015, CC BY-NC 4.0): 20 speakers (10 F, 10 M) read script 1 in a studio; the clean studio reading was played through a loudspeaker in 7 real rooms and recorded by an iPad Air (7 rooms, 2 of them also lying flat) and an iPhone 5S (3 rooms). Every version was aligned to the clean file (lags under 30 ms) and cut into the same 105 sentences (Segmented DAPS), then measured with the app's pipeline (run `vq-device.yml` 50902380491, daps job). Ten speakers per sex: treat every number as rough.

What the design separates:
- **iPhone against iPad in the same room, same playback** (the microphone and its processing only);
- **one iPad across 7 rooms** (room, distance, noise);
- **every consumer version against the studio** (loudspeaker + room + distance + device together; the loudspeaker is common to all consumer versions).

| H1\*-H2\* (dB) | F | M |
|---|---|---|
| between-speaker SD, studio (clean) | 1.87 | 2.83 |
| iPhone − iPad, same room: mean offset (balcony / bedroom / living room) | −2.26 / −0.92 / −1.02 | +0.66 / +1.78 / +0.60 |
| ... SD of that offset over speakers | 0.68 / 0.91 / 0.95 | 0.82 / 0.49 / 0.39 |
| one iPad across 7 rooms: RMS SD per speaker | 2.22 | 2.61 |
| consumer version − studio: mean offset (range over 12 versions) | −0.9 to +5.7 | −12.9 to −17.4 |
| ... SD of that offset over speakers | 0.7 to 3.1 | 5.0 to 7.9 |

| CPPS (dB) | F | M |
|---|---|---|
| between-speaker SD, studio | 0.76 | 1.79 |
| iPhone − iPad, same room | −0.44 / −1.67 / −1.62 (SD ≤ 0.27) | −0.41 / −1.54 / −1.27 (SD ≤ 0.46) |
| consumer version − studio | −3.3 to −9.0 | −2.5 to −9.0 |

Reading:
1. **The microphone alone** (iPhone against iPad, same sound field) moves H1\*-H2\* by 0.6–2.3 dB, as a near-constant offset (SD over speakers under 1 dB). That matches the literature (Penney et al. 2021: 0.8–1.7 dB) and is the honest answer to the owner's question: the device does not make weight unmeasurable, but its offset is **the same size as the differences between voices of one sex** (between-speaker SD 1.5–2.8 dB on one studio microphone).
2. **Room and distance** move it more (2.2–2.6 dB RMS across rooms on one iPad), and far-field playback through a loudspeaker removes most of H1 for men (−13 to −17 dB; a loudspeaker and a room at a distance cut the low frequencies). This part is a DAPS artefact for a user holding a phone in front of the mouth, but it shows what a distant or bass-light set-up does.
3. **CPPS** drops 2.5–9 dB in rooms (reverberation and noise at a distance), and the iPhone-against-iPad offset (0.4–1.7 dB) is again of the order of the between-speaker SD (0.8–1.8 dB).
4. H2\*-H4\* and H1\*-A3\* behave alike: device offsets of 1–5 dB against between-speaker SDs of 1.0–2.3 (H2\*-H4\*) and 3.5–5.0 dB (H1\*-A3\*).

## 4. What follows

- One reading cannot place a voice among others because of **random take-to-take variation**, which the device does not cause and averaging fixes; and a **device/set-up offset** of about 1–2 dB for a close microphone (more for a distant or bass-light one), which averaging does not fix and no blind method recovers from voiced speech alone (a cut below H2 leaves no trace except in H1; the F0-sweep fit failed, section 5).
- For women, voices differ by little more than that offset, so placing a woman's weight among other women's is not reliable on an unknown device even with averaging. For men the between-speaker spread is somewhat larger, but low-frequency cuts are larger too.
- What the app can honestly show: change against the user's own baseline (as now), and, against other voices, only coarse placement with an interval that includes the device offset, once 3 takes exist.

## 5. Candidates tried on explore (all Common Voice dev, new session pass)

New private session pass with weight frames: 19 runs of `extract-cues` (`weight_frames=true`, commit 2f8a90b, current dsp and aligner; single-session values differ from the 2026-12-17 pass by −0.2 ± 0.8 dB for H1\*-H2\* because the aligner was retrained since). Registered statistics of the original comparison (`bench/vq_device/cv_icc.py`, reusing `bench/voice_quality_compare.py`); k = 3 uses the Spearman–Brown form on the same variance components.

| measure | F ICC [95%] | M ICC [95%] | verdict (original criterion) |
|---|---|---|---|
| H1\*-H2\*, one take | 0.56 [0.43, 0.67] | 0.62 [0.53, 0.69] | fail |
| H1\*-H2\* with roll-off fit (`h12_lf`), one take | 0.35 [0.18, 0.50] | 0.46 [0.35, 0.56] | fail (worse) |
| H1\*-H2\* F0-normalised (robust within-take fit, at 200 / 120 Hz), one take | 0.52 [0.33, 0.66] | 0.57 [0.48, 0.66] | fail (worse) |
| H1\*-H2\* token-balanced (`h12_tm`), one take | 0.57 [0.43, 0.68] | 0.63 [0.55, 0.71] | fail |
| CPPS, one take | 0.61 [0.48, 0.72] | 0.65 [0.58, 0.71] | fail |
| **H1\*-H2\*, mean of 3** | **0.79 [0.70, 0.86]** | **0.83 [0.77, 0.87]** | pass |
| **H1\*-H2\* token-balanced, mean of 3** | **0.80 [0.71, 0.86]** | **0.84 [0.78, 0.88]** | pass |
| **H1\*-A3\*, mean of 3** | **0.77 [0.65, 0.84]** | **0.83 [0.76, 0.88]** | pass |
| **CPPS, mean of 3** | **0.82 [0.74, 0.89]** | **0.85 [0.81, 0.88]** | pass |
| H2\*-H4\*, mean of 3 | 0.65 [0.43, 0.76] | 0.62 [0.51, 0.71] | fail |

Speakers with 2 usable sessions: H1\*-H2\* 109 F / 300 M; CPPS 120 F / 383 M. SDC / P10–P90 range of the 3-take means: 0.41–0.51.

Caveats: (1) explore only; these speakers include the 80% that confirmed the original failure, so nothing here is a confirmed result; (2) Spearman–Brown assumes the 3 takes vary independently (separate days); 3 takes in one sitting would gain much less; (3) in Common Voice a speaker usually keeps one device, so a device offset counts as "speaker" in this ICC (section 1, point 3). The ICC therefore says a 3-take mean is **stable**, not that it is **comparable across devices**; DAPS (section 3) says the device offset is not small.

The prereg's device criterion (offset ≤ 0.5 between-speaker SD for every consumer device) fails on DAPS explore for every measure: iPhone against iPad alone reaches 0.5–1.2 between-speaker SD for H1\*-H2\* in women and up to 0.63 in men, and studio against any DAPS consumer version is far outside.

## 6. Confirmation and recommendation

**No confirmation was scored.** No unused held-out set exists for this question: every Common Voice speaker of the nine fetched subsets is in dev folds 0–3 (explored here; their confirm 80% already scored the original failure) or in fold 4 / the M3 test list (locked for other questions), and DAPS was used for explore. Options for the owner:
1. **A small own recording round (recommended)**: 20–30 people (both sexes, including trans voices) read the app's passage on their own phone and on a second device (laptop or another phone) on three days, at the app's normal distance. This is the only design that tests what matters (the same voice on different consumer devices, close-talking, unprocessed audio as the app records it) and it confirms criterion 1 and 2 at once.
2. A later Common Voice release (new speakers never fetched) for criterion 1 only; it cannot test criterion 2.
3. Accept the explore result for stability (criterion 1) and keep weight off the map until 1 is done.

Recommendation now:
- Keep weight and breathiness as **change against the user's own baseline** (unchanged).
- If the owner wants weight on the map before option 1, the only defensible display is **coarse**: the user's 3-take mean placed against Common Voice-derived ranges of the same sex with an interval of at least ±2 dB (device offset plus averaging error), which separates only clearly heavy from clearly light voices. It needs a mockup and the registered check first.
- Do not invest in blind channel compensation for H1 (the physics does not allow it) or in a learned device-invariant model (no training data).
- Cheap things that help any later test: the app already records unprocessed audio; ask the user to keep the phone at a fixed close distance (a cheap headset microphone removes most position effects; Awan et al. 2024); keep the take long enough for 300+ corrected frames; fix the formant ceiling per user across takes, since a ceiling that changes between takes adds about 1 dB of spread in women (section 1, point 4).

## 7. Literature

### Smartphones and other consumer devices against a reference microphone

- **Jannetts, Schaeffler, Beck & Cowen (2019)**, *Int J Lang Commun Disord* 54(2), 292–305: simultaneous recordings of 22 speakers on a studio microphone and several smartphones. F0 agreed well; perturbation and noise measures had device-specific bias and random error. **Schaeffler, Jannetts & Beck (2019)**, *Interspeech* 2019, 2523–2527 (same recordings): added-noise and spectral-tilt measures had a small systematic error on almost every phone, but random error differed a lot between parameters; each parameter has to be checked on its own.
- **Uloza et al. (2015)**, *Eur Arch Otorhinolaryngol* 272(11), 3391–3399: a smartphone microphone against a studio microphone for sustained /a/; high correlations for F0, jitter, shimmer and NNE, usable for screening (correlation, not absolute agreement).
- **Grillo, Brosious, Sorrell & Anand (2016)**, *Int J Telerehabil* 8(2), 9–14: two smartphones and several apps against a reference; measures other than F0 depended on the device and the software.
- **Lebacq et al. (2017)**, *J Voice* 31(5), 550–556: derived the maximal ambient-noise levels and the voice material (sustained vowel or running speech) for which smartphone measures stay valid; noise, not the phone model, set most of the limits.
- **Maryn, Ysenbaert, Zarowski & Vanspauwen (2017)**, *J Voice* 31(2), 248.e11–248.e23: CPPS and AVQI from mobile phones and tablets, with and without ambient noise, against a reference microphone; readings correlated but shifted with device and noise.
- **Penney, Gibson, Cox, Proctor & Szakay (2021)**, *Interspeech* 2021, 1389–1393: smartphones, laptops and a solid-state recorder, simultaneously. Most voice-quality measures differed significantly between devices (H1-H2 offsets of about 0.8 to 1.7 dB, CPPS lower on every consumer device); "caution for small effect sizes".
- **Sanker et al. (2021)**, *Language* 97(4), e360–e382, and **Zhang, Jepson, Lohfink & Arvaniti (2021)**, *JASA* 149(6), 3910–3916: devices and video-call software shift spectral measures (tilt, H1-H2, centre of gravity) more than formants or F0; lossy codecs and noise suppression are the largest effects.
- **Awan et al. (2024)**, *J Speech Lang Hear Res* 67(6), 1712–1730: smartphones with and without a headset microphone against a reference; correlations rs > .90 for most measures, but CPP and the low/high spectral ratio (a tilt measure) differed by device, and the tilt measure depended on how the phone was held. A cheap headset microphone at a fixed distance removed most of the position effect.
- **Bottalico et al. (2020)**, *J Voice* 34(3), 320–334: microphone type and room changed CPP and spectral measures more than F0; distance and room reverberation matter.
- **Xu et al. (2021)**, *Interspeech* 2021 ("Voice quality in telephone speech: comparing acoustic measures between VoIP telephone and high-quality recordings"): harmonic-amplitude measures, CPP and F0 were the most robust across a VoIP channel, but with offsets.

Summary: the literature agrees with the owner's intuition in one sense: smartphone readings **correlate** strongly with studio readings (r > 0.9 for CPP and tilt-type measures across speakers with a wide range, including disordered voices). What fails is **absolute agreement** for small differences: offsets of about 1–2 dB for H1-H2 and 1–3 dB for CPP(S), varying with device, holding position, distance, room and noise. Whether that matters depends on how large the differences between speakers are, which the clinical studies (mixing healthy and disordered voices) do not answer for healthy speakers of one sex.

### What H1-H2 and its corrections measure, and how robust they are

- **Hanson (1997)**, *JASA* 101(1), 466–481; **Iseli, Shue & Alwan (2007)**, *JASA* 121(4), 2283–2295: H1*-H2* corrected for the first formants (the correction the app uses). Iseli et al. show the corrected measures still depend on F0, vowel, age and sex.
- **Shue, Keating, Vicenik & Yu (2011)**, *ICPhS XVII*, 1846–1849 (VoiceSauce): the reference implementation; the corrections inherit every formant-tracking error, worst for high F0 and low F1.
- **Kreiman et al. (2012)**, *JASA* 132(4), 2625–2632; **Garellek, Samlan, Gerratt & Kreiman (2016)**, *JASA* 139(3), 1404–1410: H1*-H2* is one of several source-spectrum slopes (H1-H2, H2-H4, H4-H2kHz, H2kHz-H5kHz) needed to describe a voice; relations to glottal parameters are variable across speakers.
- **Lee, Keating & Kreiman (2019)**, *JASA* 146(3), 1568–1579, and **Keating, Kreiman & Alwan (2019)**, *ICPhS 2019* (UCLA Speaker Variability Database: one microphone, 100 speakers, three days): within-speaker variation across sentences and days is of the same order as between-speaker variation for most source measures; speakers differ more in how they vary than in a fixed value. This is the closest published analogue of the question here with the device held constant.

### Compensating the channel

- **Cepstral mean / long-term spectrum normalisation** (Atal 1974, *JASA* 55(6), 1304–1312; Furui 1981, *IEEE TASSP* 29(2), 254–272): subtracting the long-term average log spectrum removes a fixed channel, but also removes the speaker's own long-term spectral tilt, which is the quantity H1-H2 is meant to measure. Useful for recognition, not for measuring tilt.
- **Blind channel magnitude estimation from speech** (Gaubitch, Brookes & Naylor 2013, *IEEE TASLP* 21(10), 2162–2171): compares the observed long-term spectrum to a speech model per spectral class; accuracy of a few dB, worst at low frequencies where speech has little energy. A high-pass below F0 is hard to see in voiced speech, because the only energy there is H1 itself.
- **Reference-signal calibration**: playing a known signal through the phone's loudspeaker into its microphone measures speaker × microphone, and phone loudspeakers roll off far above 100 Hz, so it cannot calibrate H1 for low voices. A one-off calibration with an external reference (another device playing pink noise) is possible but is a user task.
- **F0-sweep identification** (this study, candidate h12_lf): a high-pass at fc changes H1 more than H2 only while F0 is near or below fc, so the dependence of frame H1*-H2* on F0 within one take carries information about fc, provided the voice's own H1*-H2* does not change with F0 in the same way.
- **Learned channel-invariant embeddings**: speaker-recognition embeddings are trained to be channel-invariant (joint factor analysis, Kenny et al. 2007, *IEEE TASLP* 15(4); i-vectors, Dehak et al. 2011, *IEEE TASLP* 19(4); x-vectors, Snyder et al. 2018, *ICASSP*), and non-semantic embeddings such as TRILL/TRILLsson (Shor et al. 2020, *Interspeech*; 2022) carry phonation information. None is trained to give a weight or breathiness reading; a device-invariant phonation model would need paired multi-device data with phonation labels, which no public corpus has, and a model of tens of MB in the browser.
- **Relative measures**: H1-H2 against the tilt of the same frames higher up (e.g. H2-H4 or H4-H2kHz) cancels a smooth tilt but not a low-frequency roll-off, which acts on H1 alone.

### Plausible for a browser app

| Method | What it can fix | Cost / risk |
|---|---|---|
| raw audio (`getUserMedia` without processing; already done) | browser high-pass, noise suppression, AGC | none; iOS may still apply its own processing |
| more vowels / longer takes, averaging several takes | measurement noise, sentence and day-to-day variation | user time; does not remove a device offset |
| F0-sweep roll-off fit (h12_lf) | a low-frequency roll-off near F0 | unproven; may add noise; cheap |
| long-term-spectrum equalisation above about 300 Hz | smooth tilt of the device (A3, CPPS a little) | removes speaker tilt too; no help for H1 |
| headset microphone at fixed distance (Awan 2024) | position and distance | user hardware |
| per-device calibration with an external reference | everything stationary | user task; needs a second device |
| learned device-invariant model | in principle all | no training data; size; unvalidated |

## Reproduce

- Channel simulation and DAPS: `.github/workflows/vq-device.yml` (run 50902380491; artifacts `vq-device-sim`, sha256 `7f73be22…`, and `vq-device-daps`, sha256 `fa50a9b5…`), `python3 -I bench/vq_device/channel.py sim.jsonl.gz` and `channel.py daps.jsonl.gz --devices <the 12 consumer versions>`. The DAPS artifact also holds lines named `~clean-000NN` (Segmented DAPS sentence files picked up by the file pattern); they are not versions and are left out.
- Common Voice: `extract-cues.yml` with `sessions=true`, `session_set=dev`, `weight_frames=true` (19 runs; private release `cv-sessions`, `*_frames.jsonl`), then `python3 -I bench/vq_device/cv_icc.py --phase all [--k 3] <files>` outside the checkout.
- LibriSpeech same-day and multi-day: the public artifacts of runs 50253685017 (`vq-sameday`) and 50745802209 (`vq-multiday`).
