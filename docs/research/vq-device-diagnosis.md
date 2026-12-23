# Why weight and breathiness failed the comparison with other voices, and what could fix it

Date 2026-12-21. Question from the owner: "I'm skeptical that the recording device has SUCH a strong impact to make vocal weight unmeasurable across devices. Research more thoroughly into a solution for this." Earlier result: `voice-quality-comparison-results.md` (Common Voice sessions; within-sex ICC 0.35–0.66 against 0.70; all four measures failed). Pre-registration that follows from this: `prereg-vq-device.md`. Dev data only; no locked set with a pending scoring was read, but the first channel simulation read 55 speakers of the spent M1 lists (`locked-list-incident-2026-12-21.md`); its numbers below are from the re-run without them. Aggregates only; counts of Common Voice speakers are rounded down to tens, so that no small group can be worked out. Corrections after an independent review: section 8.

## Short answer

- **For women, the device is not the main reason one reading fails; for men that is not shown.** In women most of the session-to-session spread in Common Voice is random take-to-take variation (sentences, short clips, day, a formant ceiling that changes between takes), about as large as LibriSpeech's day-to-day spread on one home microphone. The only device proxy is a change of native sample rate. It misses most device changes, so it biases towards "no effect", and it has few pairs (10 F, 40 M). In men the rate-change pairs spread more (within SD 4.20 against 3.56 dB; ICC 0.36 against 0.72 for same-rate pairs). That implies a difference between two devices with an SD of about 3 dB, comparable to the differences between men on one studio microphone (2.8 dB). Pitch change and device cannot be told apart either: a fixed low cut takes more off H1 when F0 is lower.
- **The device mostly adds a fixed offset.** With the same loudspeaker playback in the same room, an iPhone and an iPad differ by 0.6–2.3 dB in H1\*-H2\* (DAPS). That is device plus position in a far-field room, not the microphone alone; Penney et al. 2021 (live talkers, devices side by side) found 0.8–1.7 dB, which supports the size. The offset is nearly constant over speakers. That is not huge in absolute terms, but it is **about the size of the differences between voices of one sex** (1.5–2.8 dB on one studio microphone). Simulated channels show where it gets large: a low-frequency cut between H1 and H2 (high-pass at 120–160 Hz: −3.4 to −5.9 dB in men, −0.6 to −1.4 dB in women), a distant or bass-light set-up (far more), while a ±6 dB treble tilt or MP3 at 32–64 kbit/s moves H1\*-H2\* with an SD of at most 0.43 dB. CPPS is hardly touched by a microphone's frequency response, but room, distance, noise and lossy coding move it by 0.4–9 dB.
- **Averaging takes is the fix that works on the random part**: the **projected** ICC of a mean of 3 sessions passes the registered ICC criterion on explore for H1\*-H2\* (F 0.79 [0.695, 0.86], M 0.83 [0.77, 0.87]), H1\*-A3\* and CPPS (F 0.82, M 0.85). It is a Spearman–Brown projection from single sessions, not an observed mean of 3 (assumptions in section 5). No single-take reading passes, and the clever estimators tried (a low-frequency roll-off fit, F0-normalised H1\*-H2\*) made it worse.
- **What averaging cannot fix is the device offset**, and no blind method recovers it from voiced speech (a cut below H2 leaves its trace only in H1 itself). On explore, the registered device criterion (offset at most half a between-speaker SD) fails for every measure. So weight is measurable across devices to within about ±2 dB, which is enough to tell clearly heavy from clearly light voices but not to rank voices of one sex finely.
- **No unused held-out set exists** for confirmation (every Common Voice speaker of the nine subsets is in explored dev folds or a locked list). Confirmation needs an owner decision (below).

## 1. Decomposing the spread

### H1\*-H2\*: standard deviations in dB, one reading per take

| source | data | F | M |
|---|---|---|---|
| same sitting, other sentences (measurement + text) | LibriSpeech dev, two 34 s halves of one chapter (`vq-sameday` artifact; speakers on no locked list) | 0.95 (n 33) | 0.81 (n 26) |
| other day (chapter), mostly the same home microphone | LibriSpeech train, chapters as days (`vq-multiday-results.md` data; first two usable chapters) | 1.82 (n 471) | 2.22 (n 463) |
| other session, own consumer device, MP3, 12 short clips | Common Voice dev, sessions, new pass (two largest sessions) | 2.40 (n 100) | 3.65 (n 300) |
| ... of which pairs on the same native rate / with a rate change | Common Voice dev | 2.44 / 1.90 (n 90 / 10) | 3.56 / 4.20 (n 260 / 40) |
| ... of which pairs with pitch change < 1 st / ≥ 1 st | Common Voice dev | 2.53 / 2.18 | 2.82 / 4.47 |
| ... by session F0 < 110 / 110–150 / ≥ 150 Hz | Common Voice dev | – / 2.22 / 2.41 | 3.91 / 3.52 / 3.58 |
| between speakers, one studio microphone | VCTK v3 table | 1.51 | 2.77 |
| between speakers, each on their own home microphone | LibriSpeech v3 table | 3.38 | 4.10 |
| between speakers, each on their own consumer device | Common Voice dev (ANOVA) | 2.64 | 5.14 |

(Within-speaker rows, one estimator: RMS of one difference per speaker / √2. LibriSpeech pairs drop a pair more than 3.8 st apart in pitch, as the app does; Common Voice pairs are the two largest sessions, not pitch-gated. Between-speaker rows: SD of the speaker values (Common Voice: one-way ANOVA). Rows of one study use that study's take length; Common Voice takes are 12 clips with 0.5 s gaps, about 34 s of speech.)

Reading of the table:
1. **Women.** Common Voice's cross-session spread (2.4 dB) is close to LibriSpeech's day-to-day spread on one home microphone (1.8 dB). The device adds little, as far as the weak proxy shows (10 rate-change pairs). The ICC fails because the voices differ little: 2.6 dB between speakers in Common Voice, 1.5 dB on one studio microphone. A single reading cannot place a woman among other women when days move it by 2 dB and voices differ by 1.5–2.6 dB.
2. **Men.** The cross-session spread is larger (3.65 dB). Sessions within 1 st of each other spread 2.8 dB (as LibriSpeech's days, 2.2), sessions ≥ 1 st apart 4.5 dB. That split does not show that pitch is the cause: with a fixed low cut, a session at a lower F0 loses more H1, so a pitch change and the device interact (low cut × F0). A device change (rate-change proxy, n 40) adds a lot: 4.20 against 3.56 dB, ICC 0.36 against 0.72 for same-rate pairs. As variance, that is a difference between two devices with an SD of about 3 dB (√(2·(4.20² − 3.56²)) = 3.2 dB; about 2.2 dB per device), comparable to the differences between men on one studio microphone (2.8 dB). The proxy misses device changes at the same rate, so the true device share is if anything larger. The F0 band shows no clear effect (3.9 dB below 110 Hz, 3.5 at 110–150 Hz). That argues against a high-pass that changes between sessions but does not rule it out.
3. **The between-speaker spread in men is larger in Common Voice; device inflation is a hypothesis.** It is 5.1 dB in Common Voice against 2.8 (VCTK) and 4.1 (LibriSpeech). The Common Voice distribution has a long low tail (10th percentile −8.1 dB against −3.5 in LibriSpeech; mean −0.2 against +1.3 and +1.7) and a steeper fall with lower F0 (0.65 dB per semitone against 0.24). A low-frequency cut that stays with a speaker's device fits this pattern: H1 at about 100 Hz is attenuated, H2 at 200 Hz much less. If so, Common Voice counts that offset as "speaker", and a session ICC over-states comparability for men. Not tested; alternatives that fit too: other processing that stays with a speaker's device (AGC, compression, noise suppression, low-bit-rate MP3/Opus/AAC before upload); background noise and room reverberation at home; distance to the microphone (the proximity effect raises H1 when close, a far phone loses it); a different population (age, accent, reading style and effort of volunteers against audiobook and studio readers); formant-correction errors and creak, both more frequent at low F0; and the wider spread of short-clip session means. For women the between spread is not larger than LibriSpeech's.
4. **Measurement factors inside a take** (Common Voice dev, same split): fewer than 300 corrected frames: within SD 2.51 vs 1.85 dB (F), 3.87 vs 3.39 (M); a formant ceiling that changes between sessions: 2.56 vs 1.75 (F), 3.89 vs 3.54 (M). SNR has no consistent effect; creak is too rare to matter.

### CPPS (vowels)

Within SD (same estimator as above): LibriSpeech same sitting 0.61 (F) / 0.78 (M), other chapter 0.91 / 0.99, Common Voice other session 0.86 / 1.06 dB; same-rate pairs 0.82 / 1.03, rate-change pairs 1.21 / 1.22 (n 10 / 50). Between speakers: Common Voice 1.10 / 1.40, LibriSpeech 1.57 / 1.66, VCTK 1.13 / 1.47. So for CPPS the cross-session spread in Common Voice is the same as a day-to-day spread on one microphone; the corpus **level**, not the spread, is what differs (Common Voice 1.5–3.5 between-speaker SD below LibriSpeech and VCTK; MP3 at low bit rate and noise explain the direction, see the simulation).

## 2. Channel simulation (LibriSpeech dev, same take through each channel)

Run `vq-device.yml` (sim job) run 50921857109, 76 dev speakers on no locked list (40 F, 36 M), one 34 s take each, 13 conditions, the app's pipeline with every weight frame; `bench/vq_device/sim.py`, scored by `bench/vq_device/channel.py`. "ratio" = SD of the shift / between-speaker SD of the clean takes in that sex. A shift needs a usable reading in both the clean and the channel version of a take. The usable rules are the app's: 150 corrected frames for H1\*-H2\*, 1000 vowel frames for CPPS. Usable takes are given per condition. (The first run, 50902380491, also had 55 speakers of the spent M1 lists. Its H1\*-H2\* means differ from these by at most 0.55 dB, its SDs by at most 0.22 dB and its CPPS values by at most 0.05 dB. Its numbers are replaced; section 8.)

| channel | usable H1\*-H2\* takes F / M | H1\*-H2\* F: mean / SD (ratio) | H1\*-H2\* M: mean / SD (ratio) | CPPS F: mean / SD | CPPS M: mean / SD |
|---|---|---|---|---|---|
| clean (reference) | 31 / 26 | | | | |
| MP3 64 kbit/s, 48 kHz | 31 / 26 | +0.05 / 0.40 (0.15) | −0.19 / 0.24 (0.06) | −0.40 / 0.29 | −0.39 / 0.24 |
| MP3 32 kbit/s, 32 kHz | 30 / 26 | +0.12 / 0.39 (0.15) | −0.09 / 0.41 (0.10) | −1.45 / 0.70 | −1.76 / 0.59 |
| high-pass 80 Hz (2nd order) | 31 / 26 | −0.09 / 0.25 (0.09) | −1.14 / 0.55 (0.13) | +0.02 / 0.07 | +0.03 / 0.10 |
| high-pass 120 Hz | 31 / 25 | −0.56 / 0.37 (0.14) | −3.41 / 1.15 (0.27) | +0.13 / 0.12 | +0.12 / 0.11 |
| high-pass 160 Hz | 31 / 25 | −1.38 / 0.81 (0.30) | −5.87 / 1.35 (0.32) | +0.21 / 0.15 | +0.17 / 0.12 |
| high-pass 150 Hz twice (4th order) | 31 / 23 | −2.29 / 1.36 (0.51) | −9.87 / 2.60 (0.62) | +0.28 / 0.27 | +0.19 / 0.19 |
| high-pass 200 Hz | 31 / 24 | −2.61 / 1.39 (0.53) | −7.74 / 1.37 (0.32) | +0.26 / 0.17 | +0.21 / 0.13 |
| high-pass 300 Hz | 30 / 18 | −5.81 / 2.11 (0.80) | −10.58 / 0.92 (0.22) | +0.33 / 0.20 | +0.28 / 0.17 |
| treble shelf +6 dB at 2 kHz | 30 / 26 | −0.29 / 0.43 (0.16) | −0.16 / 0.30 (0.07) | +0.01 / 0.02 | +0.01 / 0.03 |
| treble shelf −6 dB at 2 kHz | 31 / 26 | +0.28 / 0.33 (0.12) | −0.02 / 0.30 (0.07) | −0.00 / 0.02 | −0.02 / 0.07 |
| bass shelf −6 dB at 300 Hz | 31 / 25 | −2.53 / 0.96 (0.36) | −1.73 / 0.71 (0.17) | +0.08 / 0.04 | +0.07 / 0.04 |
| "phone": high-pass 150 + treble +4 dB + MP3 64k | 30 / 23 | −1.21 / 0.82 (0.31) | −5.36 / 1.32 (0.31) | −0.21 / 0.35 | −0.24 / 0.32 |

Between-speaker SD of the clean takes: H1\*-H2\* 2.64 (F) / 4.22 (M); CPPS 1.97 / 2.01. CPPS is usable in every take (40 F, 36 M) in every condition. Few usable H1\*-H2\* takes per sex (18–31): the SDs are rough. At high-pass 300 Hz in men only 18 of 26 takes stay usable. The lost takes are probably the most attenuated ones, so that row under-states the shift.

- Every channel acts mainly as an **offset** (mean shift) with a smaller spread around it (SD 0.2–2.6 dB). The offset would cancel against the same device's own baseline, but it shifts the user against other voices.
- The offset depends on the low-frequency response at H1 (and so on F0): harmless above H1, large when the cut sits between H1 and H2. A steeper cut (150 Hz twice) acts like a higher one.
- H1\*-A3\* moves with any tilt (−2.9 / +2.6 dB in F and −2.4 / +2.5 dB in M for a ±6 dB treble shelf), so it is the most device-sensitive; H2\*-H4\* barely moves, but the voices differ little in it.
- CPPS is robust to the microphone's response and sensitive to lossy coding and noise (`recording-problems-results.md`). The app records uncompressed audio, so MP3 does not apply to the user; it does apply to the Common Voice reference.
- **Not simulated**, and each can matter on a real phone: automatic gain control and dynamic range compression, noise suppression and echo cancellation (if the browser or the OS applies them despite the request for raw audio), speech codecs (Opus, AAC) and their bandwidth switching, background noise at realistic levels, room reverberation, and distance to the microphone (with the proximity effect, which raises the low frequencies when the phone is close). The simulation therefore shows the response part of the channel only.

## 3. Real devices on the same speech (DAPS)

DAPS (Mysore 2015, CC BY-NC 4.0): 20 speakers (10 F, 10 M) read script 1 in a studio; the clean studio reading was played through a loudspeaker in 7 real rooms and recorded by an iPad Air (7 rooms, 2 of them also lying flat) and an iPhone 5S (3 rooms). Every version was aligned to the clean file (lags under 30 ms) and cut into the same 33 sentences per take (Segmented DAPS), then measured with the app's pipeline (run `vq-device.yml` 50902380491, daps job). Ten speakers per sex: treat every number as rough.

What the design separates:
- **iPhone against iPad in the same room, same playback** (the device and its processing, plus its position in a far-field room: the two devices did not sit at the same spot, so distance and room response differ too);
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
1. **Device plus position in a far-field room** (iPhone against iPad, same room and playback) moves H1\*-H2\* by 0.6–2.3 dB, as a near-constant offset (SD over speakers under 1 dB). It is not the microphone alone. Penney et al. 2021 recorded live talkers on devices side by side and found 0.8–1.7 dB, which supports the size of the offset. That is the honest answer to the owner's question: the device does not make weight unmeasurable, but its offset is **the same size as the differences between voices of one sex** (between-speaker SD 1.5–2.8 dB on one studio microphone).
2. **Room and distance** move it more (2.2–2.6 dB RMS across rooms on one iPad), and far-field playback through a loudspeaker removes most of H1 for men (−13 to −17 dB; a loudspeaker and a room at a distance cut the low frequencies). This part is a DAPS artefact for a user holding a phone in front of the mouth, but it shows what a distant or bass-light set-up does. It does not explain the women: their consumer versions read up to 5.7 dB **higher** than the studio, and a low-frequency cut can only lower H1\*-H2\*. Something else raises it in women at a distance, for example reverberation and noise filling the spectrum between harmonics, or formant-correction errors. The cause is open.
3. **CPPS** drops 2.5–9 dB in rooms (reverberation and noise at a distance), and the iPhone-against-iPad offset (0.4–1.7 dB) is again of the order of the between-speaker SD (0.8–1.8 dB).
4. H2\*-H4\* and H1\*-A3\* behave alike: device offsets of 1–5 dB against between-speaker SDs of 1.0–2.3 (H2\*-H4\*) and 3.5–5.0 dB (H1\*-A3\*).

## 4. What follows

- One reading cannot place a voice among others because of **random take-to-take variation**, which averaging fixes (in women the device adds little to it; in men the device share is uncertain and may be large, section 1, point 2); and a **device/set-up offset** of about 1–2 dB for a close microphone (more for a distant or bass-light one), which averaging does not fix and no blind method recovers from voiced speech alone (a cut below H2 leaves no trace except in H1; the F0-sweep fit failed, section 5).
- For women, voices differ by little more than that offset, so placing a woman's weight among other women's is not reliable on an unknown device even with averaging. For men the between-speaker spread is somewhat larger, but low-frequency cuts are larger too.
- What the app can honestly show: change against the user's own baseline (as now), and, against other voices, only coarse placement with an interval that includes the device offset, once 3 takes exist.

## 5. Candidates tried on explore (all Common Voice dev, new session pass)

New private session pass with weight frames: 19 runs of `extract-cues` (`weight_frames=true`; 12 runs at commit 2f8a90b, 6 at 3a8571d, 1 at 912ded1, whose `crates/` and `extract-cues.yml` are identical; current dsp and aligner; single-session values differ from the 2026-12-17 pass by −0.2 ± 0.8 dB for H1\*-H2\* because the aligner was retrained since). Registered statistics of the original comparison (`bench/vq_device/cv_icc.py`, reusing `bench/voice_quality_compare.py`); "Mean of 3" rows are **projected**, not observed: the Spearman–Brown form on the single-session variance components (no speaker has 6 usable sessions).

| measure | F ICC [95%] | M ICC [95%] | verdict (original criterion) |
|---|---|---|---|
| H1\*-H2\*, one take | 0.56 [0.43, 0.67] | 0.62 [0.53, 0.69] | fail |
| H1\*-H2\* with roll-off fit (`h12_lf`), one take | 0.35 [0.18, 0.50] | 0.46 [0.35, 0.56] | fail (worse) |
| H1\*-H2\* F0-normalised (robust within-take fit, at 200 / 120 Hz), one take | 0.52 [0.33, 0.66] | 0.57 [0.48, 0.66] | fail (worse) |
| H1\*-H2\* token-balanced (`h12_tm`), one take | 0.57 [0.43, 0.68] | 0.63 [0.55, 0.71] | fail |
| CPPS, one take | 0.61 [0.48, 0.72] | 0.65 [0.58, 0.71] | fail |
| **H1\*-H2\*, mean of 3 (projected)** | **0.79 [0.695, 0.86]** | **0.83 [0.77, 0.87]** | pass |
| **H1\*-H2\* token-balanced, mean of 3 (projected)** | **0.80 [0.71, 0.86]** | **0.84 [0.78, 0.88]** | pass |
| **H1\*-A3\*, mean of 3 (projected)** | **0.77 [0.65, 0.84]** | **0.83 [0.76, 0.88]** | pass |
| **CPPS, mean of 3 (projected)** | **0.82 [0.74, 0.89]** | **0.85 [0.81, 0.88]** | pass |
| H2\*-H4\*, mean of 3 (projected) | 0.65 [0.43, 0.76] | 0.62 [0.51, 0.71] | fail |

Speakers with 2 usable sessions: H1\*-H2\* 100 F / 300 M; CPPS 120 F / 380 M. SDC / P10–P90 range of the 3-take means: 0.41–0.51.

Caveats: (1) explore only; these speakers include the 80% that confirmed the original failure, so nothing here is a confirmed result; (2) the projection assumes session errors that are independent and of equal variance. Common Voice "sessions" are gaps in clip numbers, not guaranteed separate days, and 3 takes in one sitting would gain much less. No mean of 3 was observed; (3) in Common Voice a speaker usually keeps one device, so a device offset counts as "speaker" in this ICC (section 1, point 3). The ICC therefore says a 3-take mean is **stable**, not that it is **comparable across devices**; DAPS (section 3) says the device offset is not small.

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

## 8. Corrections (2026-12-21, after an independent review)

An independent review of this study found the problems below. Each is corrected in the sections above; the old wording and numbers are given here.

1. **Locked-list speakers.** The first channel simulation (run 50902380491) took its 131 speakers from `libri_halves.py`, which left out only the M3b list. 55 of them are on the spent M1 lists (`test_list.json`, `test_list_v2.json`; both scored once on 2026-12-12, nothing pending): `locked-list-incident-2026-12-21.md`. Section 2 is now the re-run on the 76 clean speakers (run 50921857109). Old values, for comparison: between-speaker SD of the clean takes 2.82 (F) / 3.94 (M); high-pass 120–160 Hz −3.1 to −5.6 dB (M), −0.5 to −1.3 dB (F). The same-sitting row of section 1 came from the same-day study's takes, which hold the same 55 speakers. It is now computed without them: 0.95 / 0.81 dB, old 0.97 / 0.83; CPPS 0.61 / 0.78, old 0.60 / 0.79.
2. **"The device is not the main reason one reading fails" was overstated, above all for men.** The sample-rate change is a weak device proxy that leans towards "no effect", and it has 10 F and 40 M pairs. In men the same-rate ICC is 0.72 against 0.36 with a rate change, which implies a device component of about 3 dB SD between two devices. The pitch explanation is confounded with low cut × F0. The claim now holds for women only (short answer, section 1, section 4, `docs/plan.md`).
3. **Mixed estimators in the spread table.** The "other session" row was the ANOVA within-speaker SD over up to 3 sessions (2.33 / 4.05 dB; CPPS 0.87 / 1.04). Its sub-rows were RMS/√2 of one pair per speaker. Every within-speaker row now uses RMS/√2 of one pair per speaker: other session 2.40 / 3.65 (CPPS 0.86 / 1.06); other day 1.82 / 2.22, old 1.94 / 2.16 by an unrecorded estimator (CPPS 0.91 / 0.99, old 0.93 / 1.06).
4. **DAPS iPhone − iPad is device plus position in a far-field room**, not "the microphone alone". Penney et al. 2021 support the size of the offset. The women's consumer versions read higher than the studio (up to +5.7 dB), which the low-frequency explanation of section 3 cannot produce.
5. **The 3-session ICC is projected** (Spearman–Brown), not observed. Its assumptions are stated in section 5. The lower end for H1\*-H2\* in women is 0.695, previously printed as 0.70.
6. **Men's between-speaker inflation by a device low cut is a hypothesis.** Alternatives are listed in section 1, point 3.
7. **Section 2 now reports every condition**: high-pass 150 Hz twice and high-pass 300 Hz were run but not shown. It also gives the usable takes per condition and lists the channel effects not simulated.
8. **DAPS: 33 sentences per take**, not 105. The `~clean-000NN` lines of the DAPS artifact came from a file pattern that also matched the Segmented DAPS sentence files. `daps_takes.py` now reads version files only and refuses two files for one version (`bench/vq_device/test_vq_device.py`). The DAPS numbers came from the 15 real versions and do not change.
9. **Commits of the Common Voice pass**: 12 runs at 2f8a90b, 6 at 3a8571d and 1 at 912ded1, not 19 at 2f8a90b. The code is identical.

## Reproduce

- Channel simulation: `.github/workflows/vq-device.yml` with `part=sim` (run 50921857109 at 91add3a, artifact `vq-device-sim`, sha256 `9d91cf7d…`; 76 speakers on no locked list), `python3 -I bench/vq_device/channel.py sim.jsonl.gz`. The first run, 50902380491 (`vq-device-sim`, sha256 `7f73be22…`), also holds 55 speakers of the spent M1 lists: do not use it.
- DAPS: run 50902380491 (`vq-device-daps`, sha256 `fa50a9b5…`), `channel.py daps.jsonl.gz --devices <the 12 consumer versions>`. That artifact also holds lines named `~clean-000NN` (Segmented DAPS sentence files picked up by the old file pattern); they are not versions and are left out.
- Common Voice: `extract-cues.yml` with `sessions=true`, `session_set=dev`, `weight_frames=true` (19 runs at 2f8a90b, 3a8571d and 912ded1, same code; private release `cv-sessions`, `*_frames.jsonl`), then `python3 -I bench/vq_device/cv_icc.py --phase all [--k 3] <files>` outside the checkout.
- LibriSpeech same-day and multi-day: the public artifacts of runs 50253685017 (`vq-sameday`) and 50745802209 (`vq-multiday`).
