# Pre-registration, part 2: Heard as on noisy recordings and with few vowels (2026-12-24)

A separate second part of `prereg-band-heard.md`, written and committed before any take of this part was built or measured. Code: `bench/bandheard/noisy.py` (noise), `score2.py` (scoring, test `test_score2.py`), the rest as in part 1; workflow `.github/workflows/band-heard-2.yml`, one dispatch. Results go to `docs/research/band-heard-results.md`. Scored once.

**Seen before:** the first scoring of part 1 (run 51461951483), which has no added noise, and in its public takes how often the app rejects resonance by itself: at full band about a fifth of the takes for noise and, of the short ones, about a quarter for few vowels. In a trial with two made-up recordings of the app, noise at 12 to 19 dB moved Heard as by at most about 0.1. Those two were also used to check that the added noise gives the level asked for (the app reads about 0.4 dB less).

## Question

The result page also leaves resonance out when a recording is "Too noisy" (voice 11 to 20 dB over the background) and with "Few vowels" (under 20 used). Heard as still uses it there. Which measurements may it use?

## Takes

The speakers of part 1 with Amendment 1, and every other female development speaker of LibriSpeech train-clean-360 (192; `speakers.json` key `part2`), since the reference has to be clean and criterion 3 needs 250 people per label group. Common Voice as before, private.

**Too noisy.** The long and the short take, with white noise (hiss), pink noise (a fan, traffic) and noise with the long-term spectrum of the take itself (a crowd far away), at 12, 15 and 18 dB by the power of the voice while it speaks. Reference: the same take without added noise, when the app reads at least 20 dB there, finds no band end under 5 kHz and gives an estimate. A version counts only where the app takes the recording and itself leaves resonance out for noise. By the app's own reading there are two ranges, 11 to 15 dB and 15 to 20 dB; for each noise a person gives one version to each range, the one nearest its middle (13 and 17.5 dB).

**Few vowels.** No noise is added. The versions are the first sentences of the long take up to at least 15, 8 and 5 seconds, where the app takes the recording and itself leaves resonance out for few vowels. Two ranges: 10 to 19 vowels and under 10; a person gives the longest version that falls in each. Reference: the person's long take, when nothing about resonance is rejected there. Part of the shift is then the difference between a short and a long reading. That is meant: it is what the person would see.

## Criteria and decision

The five sets, the shift, criteria 1 to 4, the rule for each measurement on its own, the statistics and the privacy rules are those of part 1, unchanged. Each of the two cases is decided alone. A set must pass in every cell of its case: three noises × two ranges × two lengths, or the two vowel ranges.

- The first set that passes and leaves out every measurement that fails on its own is the answer to "what can be used".
- Heard as must not use what the page rejects, so the first passing set **without resonance** is given too. If the first answer includes resonance and this one does not exist or is worse, the choice is between the two rules and goes to the lead.
- If no set passes but one fails only because too few people are in a cell, the answer is "not settled", not "no estimate".
- Otherwise: no estimate.

The factor for the shown range is found as in part 1.

## Expected

- Too noisy: "s" fails on its own under white noise. The set without "s" and resonance passes at 15 to 20 dB and at 11 to 15 dB (50 %); pitch only fails criterion 4.
- Few vowels: 10 to 19 vowels pass with all seven or without "s" and resonance (45 %); under 10 vowels fail everywhere (60 %), so the case as a whole gives no estimate (55 %).

## Limits

Steady, made-up noise. No talking close by, no noise suppression, no echo. Few vowels come here from short readings; in the app they also come from creaky, quiet or unclear vowels in a full one, which this does not test. Noise and few vowels together are only covered where short noisy takes happen to have both.

## Note (2026-12-24, before any take was measured)

The first dispatch (51483212997) stopped where the noise is made: the runners lacked scipy, which `bench/recfx/degrade.py` loads. No job produced a result; it was cancelled. The workflow now installs scipy. Nothing else changed; the next dispatch is the one that counts.
