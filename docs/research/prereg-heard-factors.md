# Pre-registration: how wide the shown range of Heard as has to be (2026-12-24)

Written and committed before the scorer has seen any session or take of a private speaker. Code: `bench/bandheard/factors.py`, test `test_factors.py`; workflow `.github/workflows/band-heard-factors.yml`. Scored once. Results go to `docs/research/band-heard-results.md`.

**Known before:** the results of the narrow-band study, and an independent review of it, which found that the range, meant to hold 90 %, holds 87 to 88 % of new good takes, 82 to 84 % at 5.5 kHz without "s", 85 to 88 % at 15 to 20 dB and 78 to 79 % with 10 to 19 vowels. It expects a factor of about 1.1 for a good take. The scorer was tried on made-up takes, and its position and range were compared with the app's on 40 public takes.

## Question

The range is drawn from the measurement error between sittings (`sigma_e`, `bench/map_dimensions_frozen.json`). By what factor must that error grow, in each case, so that the range holds 90 %? The factor multiplies the error of the measurements before Heard as is computed. The finished range is not stretched.

| Case                  | Takes (development speakers of the narrow-band study)                                       |
| --------------------- | ------------------------------------------------------------------------------------------- |
| good                  | the long take: at least 20 dB, resonance not rejected                                       |
| 5 to 7 kHz, without s | the 5.5 kHz versions, steep and gentle, long and short; estimate and range from the other six |
| 15 to 20 dB           | the noisy versions in that range with at least 20 vowels                                    |
| 10 to 19 vowels       | the longest of the short versions in that range, at least 20 dB                              |

## Method

1. **Error between sittings.** Common Voice development speakers (folds 0 to 3, never a locked list) with at least two complete sessions of at least 20 dB, 20 vowels and all seven measurements; the three largest sessions of each. An error is the session's distance from the speaker's mean, times √(n / (n - 1)) for n sessions. A fifth of these speakers also gave `sigma_e`.
2. **A take as recorded** is the case's version plus one such error, drawn from a speaker of the same label group. The usual voice is the good take without the error. 20 draws per person and case, shared over the person's versions; each person counts once.
3. The range is drawn around the take as recorded. It **holds** when the position of the usual voice is inside, both cut at ±1.5 as in the app.
4. **The factor** is the smallest of 1.00, 1.05 … 3.00 at which the mean of the women's and the men's share is at least 90 %. A factor is **even** when each group is then within 87 to 93 %. If it is not, that is reported and the factor still used, since one factor per case is wanted and the voice's gender is not known.
5. **Map voices.** There the range is drawn around the usual voice and has to hold a new take. The same is counted this way round. The factor of a good take is used for both when each group is then within 87 to 93 %; otherwise map voices get their own.
6. **The one-take errors of the seven measurements** (±1.645 times the square root of the diagonal of `sigma_e`) are checked against the same sessions, each by itself. The factor of a good take is used for a measurement when each group is then within 87 to 93 %; otherwise that measurement gets its own factor, by rule 4.

Expected: good 1.05 to 1.15, 5 to 7 kHz 1.2 to 1.35, 15 to 20 dB 1.1 to 1.25, 10 to 19 vowels 1.4 to 1.6; at least two of the seven measurements need their own factor (60 %).

## Privacy and limits

Common Voice sessions and takes are read in the job only. Shares are written by `bench/private_out.py`; the log shows hashes. Factors are rounded to 0.05.

Sittings are Common Voice sessions, often on the same device: another microphone is not covered. The band case has takes at 5.5 kHz only, the worst end of 5 to 7 kHz. Takes in two cases at once are not measured.

## Amendment 1 (2026-12-24, written after the first result)

**Seen:** run 51510920310, as registered. The range holds the usual voice in 91 to 99 % of takes at factor 1 for a good take, at 5 to 7 kHz without "s", and at 15 to 20 dB. Only 10 to 19 vowels need more: 1.15. Six of the seven measurements hold over 90 % too; vowel spread needs 1.10. This does not agree with the review, which found 87 to 88 % for a good take.

**Likely reason:** two questions. Does the range hold the person's **usual voice** (the text "9 in 10 times, your usual result is on the line")? Or does it hold their **next take** (the text "other recordings usually …")? The next take has an error of its own, so the second needs a wider range. For a map voice the range is drawn around all its speech, so both are the same there.

**A weakness of the first run:** a session can hold more speech than a take in the app, and then has a smaller error.

`bench/bandheard/factors2.py`, run once. Both meanings, the four cases, factors from 0.50 in steps of 0.05, and the errors from (a) the sessions as before, (b) only sessions with 15 to 60 s of speech, if at least 50 women and 50 men have two of them. The next take is the good take with the error of another real session of the same speaker; here the errors are as measured, without the correction for the mean. The rest is unchanged.

This decides nothing by itself. It gives a factor for each meaning; the lead chooses the meaning, and the text has to say it.

Expected: next take, good: 1.15 to 1.3 with all sessions, 0.05 to 0.15 more with short ones.
