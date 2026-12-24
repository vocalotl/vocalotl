# A band check that uses the speech itself: results (2026-12-24)

Plan: `prereg-band-check.md`. All numbers: `bench/bandcheck/results/bandcheck.md` (runs 51632987566 and 51652522726, scored once).

**No new check is taken.** Both candidates fail two of the seven criteria fixed beforehand: they refuse too many good takes of women, and they take too many voices with few or lisped "s" sounds for a bad microphone. Today's check stays.

## The registered study

A plain rule was to miss at most 10 % of the shifted takes. On the explore speakers the best one missed 29 to 32 %, so that study ended there (Amendment 2). A simpler rule, chosen on the same speakers, then got one test on about 770 other people.

## The one test

Long takes; short ones are alike. The cuts are **simulated** on real recordings.

|                                          | Women, new  | Women, today | Men, new         | Men, today | Limit |           |
| ---------------------------------------- | ----------- | ------------ | ---------------- | ---------- | ----- | --------- |
| Shifted takes that slip through          | 27 %        | 66 %         | 35 %             | 64 %       | 45 %  | holds     |
| Sudden ends under 5 kHz, found           | about 100 % | 89 to 96 %   | about 100 %      | 85 to 98 % | 95 %  | holds     |
| Phone band and 300 Hz cut: low end found | about 100 % | never        | about 100 %      | never      | 95 %  | holds     |
| Good takes refused                       | 3 to 5 %    | 0 to 2 %     | 0 to 2 %         | 0 to 2 %   | 3 %   | **fails** |
| Soft "s" taken for a microphone          | 3 to 6 %    | 0 to 2 %     | 4 %              | 0 to 2 %   | 5 %   |           |
| Lisped "s"                               | 3 to 6 %    | 0 to 2 %     | 5 % (short: 6 %) | 0 to 2 %   | 5 %   | **fails** |
| Few "s" sounds                           | 4 to 6 %    | 0 to 2 %     | 7 %              | 0 to 2 %   | 5 %   | **fails** |
| Dull voice                               | 3 to 6 %    | 0 to 2 %     | 0 to 3 %         | 0 to 2 %   | 5 %   |           |

A range such as "3 to 5 %" hides counts of fewer than ten private speakers. "Either check" (new or today's) fails the same two criteria.

**What it says when it speaks:**

| Cut                                 | Said                   | How often                  |
| ----------------------------------- | ---------------------- | -------------------------- |
| 3.4 phone, 3.9 link, 4.7 steep, GSM | sudden end under 5 kHz | about 100 %                |
| 5.5 steep                           | sudden end over 5 kHz  | about 100 %                |
| 6 steep                             | sudden end over 5 kHz  | 70 to 76 %                 |
| 3.4 / 3.9 / 4.7 gentle              | mostly "gradual"       | 79 / 56 to 59 / 20 to 25 % |
| 300 Hz steep / gentle               | low end cut            | about 100 % / 71 to 90 %   |

**A missing low end makes the pitch wrong.** The median is off by a semitone or more in 23 % of women and 64 % of men on a simulated phone line, and in 38 % and 80 % with a steep 300 Hz cut. "Pitch still counts" is untrue there. This does not depend on the new check: today's check already finds the phone line in 86 to 94 % of takes.

**Real devices** (DAPS, 20 readers, iPhone and iPad in rooms): neither check says anything on 450 device takes or 40 studio takes. In 82 of the device takes Heard as moved by 0.2 or more all the same. Rooms and microphone tone do that without a band end, and no band check sees it.

**What it cannot do**, in one line: _It does not notice every microphone that dulls the sound, nor rooms, nor a cut with hiss on top._

Today's check has a gap between groups as well: on a Bluetooth link with hiss it finds 25 to 31 % for women, and 4 to 6 % for men.

## Where the false alarms come from (looked at afterwards)

Public takes of the test only (LibriSpeech, VCTK). Women are refused because of the **low end** rule (limit 8 dB), voices with few "s" because of the **gradual** ends. Sudden ends cause almost none. So a narrower check says only two things: a sudden end, and a low end that is 12 dB down.

| Long takes                               | Women       | Men         |
| ---------------------------------------- | ----------- | ----------- |
| Shifted takes that slip through (today)  | 48 % (63 %) | 50 % (59 %) |
| Good takes refused                       | 0 %         | 0 %         |
| Any of the four voices, at most          | 0.4 %       | 0 %         |
| Sudden ends under 5 kHz, found           | 100 %       | 100 %       |
| Phone band and 300 Hz cut: low end found | 99 %        | 100 %       |

**This is a lead, not a result.** It was chosen after the test, on some of its speakers. It needs its own criteria and one test on people not used here. It says nothing about gentle cuts.

## What a trained model would need

Gentle roll-offs need one: on the explore speakers a model with several hundred weights missed 9 to 12 % of shifted takes and refused 0 to 2 % of good ones.

- **Data:** the 247 explore people were enough to fit it. The hard part is real microphones: several hundred people on many known devices, not simulated cuts. We hold 20 readers.
- **Size and time:** a few kilobytes. The band levels are the cost, and the plain rule needs them too: about 25 ms for a 30 s take in WASM on the build machine; a slow phone is perhaps five times slower (not measured).
- **Fair to dull voices:** no corpus says whose voice is dull. So judge false alarms on the dullest tenth of good takes, for women and men apart, with the same limit for both; and let the model say "gradual, may be your voice" instead of "bad microphone".
