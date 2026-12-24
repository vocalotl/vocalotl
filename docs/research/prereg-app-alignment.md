# The app's alignment against the pipeline's: what is measured, and the rule for a second decode

Written 2026-12-24, before any of this was run. Script: `bench/apppipeline/alignstudy.mjs`; workflow `app-pipeline-takes`.

**Question.** The app aligns with the robust word graph (skips, repeats, garbage); the pipeline aligns strictly. On 55 public development readings single measurements differ by up to 1.4 times one take's error (`docs/architecture.md`). Why, how much does "Heard as" move, and can a second, strict decode remove the difference for a clean reading?

**Takes.** The same 55 readings (`bench/apppipeline/devtakes.py`: VCTK and LibriSpeech development speakers). No test speaker, no locked set, no private data.

**Measured.**

1. Per take, on the same posteriors, the robust path against the strict path: words not visited (skips), words visited more than once (repeats), garbage runs and their lengths, words whose pronunciation differs, and phone edges that differ.
2. Per take, "Heard as" from the robust and from the strict measurements: the difference of the two positions as a share of the width of the robust range; the median, the worst, and how many change the heading.
3. The candidate below against the pipeline, per measurement.

**Candidate, fixed now.** Decode robust as today. Decode strict as well, and measure from the strict path, only when the robust path has

- no word left out and no word visited twice, and
- no garbage run of 12 frames (120 ms) or more.

12 frames is three phones at the aligner's minimum duration (`d` = 4 frames each): the length of a short word. A shorter run cannot hold an inserted word of that size. Otherwise the robust path stands. The live aligner is not touched.

**Pass mark, fixed now.** Build it only if all three hold on the 55 takes:

- of the (take, measurement) pairs that differ from the pipeline by more than 0.1 of one take's error today, at most a quarter still do;
- no measurement's worst difference grows;
- the added strict decode takes under 1.0 s for a 30 s reading in Chromium with the CPU slowed 4 times.

Reported beside it, not used to decide: how many takes the rule covers at run limits of 4 and 24 frames.
