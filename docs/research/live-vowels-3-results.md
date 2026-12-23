# Results: one resonance value for nearly every vowel (2026-12-23)

Pre-registered in `prereg-live-vowels-3.md` (65862d2, amended twice and reviewed twice before any score). Frozen in `bench/livevowel/w3_frozen.json` (sha256 2e6e2a59…3884): labeller `sep320a` (sha256 a7bfb3e9…c4dd), code, streams.

phone arm confirm run (scored once): 51247439195

clean arm confirm run (scored once): 51248461835

free arm confirm run (scored once): 51248480086

held arm confirm run (scored once): 51248498684

Every run is attempt 1; the guard passed twice in each, nothing broke, nothing was repeated. Figures: artifacts `w3-confirm-ARM` and `w3-confirm-text-ARM`.

## Decision under the registered rule

**Every criterion is met in all four arms, so the new labeller goes into the app, still hidden,** with its search and the display rule for held vowels (`w3_criteria.py outcome`: running speech, free speech and held vowels all yes).

In plain terms, of every ten vowels that can be measured:

|                      | Right dot today | Right dot now | Wrong dots, share of all dots, today → now |
| -------------------- | --------------- | ------------- | ------------------------------------------ |
| people's own devices | 3.0             | **6.3**       | 32 % → 34 %                                |
| clean recordings     | 4.3             | **7.3**       | 22 % → 25 %                                |
| the same in noise    | 4.1             | **7.1**       | 23 % → 27 %                                |
| free speech          | 2.2             | **5.0**       | 47 % → 48 %                                |

**What this does not say**

- **Free speech passed with nothing to spare.** V2 is 0.7505 against 0.75: 3,167 of 4,220 vowels, and 3,165 were needed. V10 is 0.519 against 0.50. Nearly every second dot in free speech is wrong.
- **Noise: labelling only.** Against the quiet recording of the same speech only 0.570 is right, and dots read 0.7 % (women) and 2.2 % (men) too bright. That would fail V5. **No dots without a "Too noisy" gate that is fast enough; the app has none yet.**
- **More dots also means more wrong ones:** 1,321 → 3,049 on phones in 75 minutes, next to 2,839 → 5,926 right ones.
- **"Right" starts at about 0.3 to 0.4**, not at zero: that is what the same dots reach with no vowel label at all (`NEW-NOLABEL`).
- **Held "ah" is shown less than on explore:** 0.69 and 0.72 of the hold, against 0.81 and 0.87. The criterion (0.60) is met; the three quarters aimed at when the rule was chosen are not.

## Criteria

|     | Criterion                       | Limit                   | Phone    | Clean, quiet | Clean, noise | Free     |
| --- | ------------------------------- | ----------------------- | -------- | ------------ | ------------ | -------- |
| V1  | right over `TODAY`, lower bound | ≥ 0.15 (free 0.10)      | +0.318 ✓ | +0.289 ✓     | +0.292 ✓     | +0.254 ✓ |
| V2  | given                           | ≥ 0.80 (free 0.75)      | 0.859 ✓  | 0.912 ✓      | 0.895 ✓      | 0.750 ✓  |
| V3  | right over `OLD+`, lower bound  | > 0; free reported only | +0.042 ✓ | –            | –            | +0.034 ✓ |
| V4  | dot right over `TODAY`          | ≥ −0.05 (noise −0.08)   | −0.022 ✓ | −0.029 ✓     | −0.043 ✓     | −0.013 ✓ |
| V5  | bias, women                     | within 0.01             | −0.004 ✓ | −0.001 ✓     | +0.001 ✓     | +0.002 ✓ |
| V5  | bias, men                       | within 0.01             | −0.002 ✓ | +0.003 ✓     | +0.000 ✓     | −0.002 ✓ |
| V5  | bias, women against men         | ≤ 0.015                 | 0.002 ✓  | 0.004 ✓      | 0.001 ✓      | 0.004 ✓  |
| V5  | right, women against men        | ≤ 0.10                  | 0.014 ✓  | 0.030 ✓      | 0.044 ✓      | 0.013 ✓  |
| V10 | dot right                       | ≥ 0.60 (free 0.50)      | 0.660 ✓  | 0.754 ✓      | 0.730 ✓      | 0.519 ✓  |

|     | Held vowels                | Limit  | Alone (40 speakers) | After sentences (36) |
| --- | -------------------------- | ------ | ------------------- | -------------------- |
| V6  | "ah" shown                 | ≥ 0.60 | 0.691 ✓             | 0.717 ✓              |
| V6  | "ee" shown                 | ≥ 0.60 | 0.784 ✓             | 0.769 ✓              |
| V6  | "ah" holds without a value | ≤ 0.10 | fewer than 10 ✓     | fewer than 10 ✓      |
| V6  | "ee" holds without a value | ≤ 0.10 | none ✓              | none ✓               |
| V8  | "ah" right label, of shown | ≥ 0.75 | 0.863 ✓             | 0.884 ✓              |
| V8  | "ee" right label, of shown | ≥ 0.90 | 1.000 ✓             | 1.000 ✓              |
| V9  | "oo" shown                 | ≤ 0.20 | 0.083 ✓             | 0.081 ✓              |

V7 (size, cost) was met before the freeze: 1.39 MB; labeller with search p95 at most 11.7 ms per 100 ms at 4× throttle.

`OLD+` (the shipped labeller with the search) would not have gone in: it fails V4 on phones (−0.081), in quiet clean speech (−0.051) and in free speech (−0.083), V2 and V10 in free speech, and V6. In noise it meets everything.

**V1 credits mostly the search, V3 the labeller.** On phones the search and shorter pieces bring +0.278, the new labeller another +0.053.

## All rows

`-ALL` shows everything, `-FILTER` only pieces whose halves agree within 15 %, also in running speech. `READ*` follow the known text; `RECORDED` is the saved check-in's path.

**Phone** (60 speakers, 10,925 vowels, 85 % of them measurable)

| Row           | Right (95 %)        | Women / men   | Given | Dots  | Wrong dots | Dot right | Bias women / men |
| ------------- | ------------------- | ------------- | ----- | ----- | ---------- | --------- | ---------------- |
| `TODAY`       | 0.302 (0.282–0.321) | 0.302 / 0.302 | 0.404 | 4,160 | 1,321      | 0.682     | +0.007 / −0.004  |
| `OLD+`        | 0.580 (0.561–0.598) | 0.577 / 0.583 | 0.839 | 9,064 | 3,615      | 0.601     | −0.001 / +0.000  |
| `OLD+-ALL`    | 0.581 (0.562–0.599) | 0.579 / 0.584 | 0.840 | 9,093 | 3,631      | 0.601     | −0.001 / +0.000  |
| `OLD+-FILTER` | 0.400 (0.375–0.425) | 0.388 / 0.413 | 0.536 | 5,741 | 1,988      | 0.654     | +0.011 / −0.003  |
| `NEW`         | 0.633 (0.615–0.650) | 0.626 / 0.640 | 0.859 | 8,975 | 3,049      | 0.660     | −0.004 / −0.002  |
| `NEW-ALL`     | 0.635 (0.617–0.652) | 0.628 / 0.641 | 0.861 | 9,016 | 3,066      | 0.660     | −0.004 / −0.002  |
| `NEW-FILTER`  | 0.424 (0.400–0.447) | 0.402 / 0.446 | 0.541 | 5,614 | 1,647      | 0.707     | +0.013 / −0.006  |
| `NEW-NOLABEL` | 0.347 (0.333–0.361) | 0.341 / 0.353 | 0.861 | 9,016 | 5,751      | 0.362     | −0.010 / +0.040  |
| `READ`        | 0.750 (0.736–0.763) | 0.751 / 0.748 | 0.951 | 9,385 | 2,352      | 0.749     | −0.001 / +0.003  |
| `READ-JUMPS`  | 0.745 (0.731–0.759) | 0.747 / 0.742 | 0.949 | 9,423 | 2,432      | 0.742     | −0.002 / +0.003  |
| `READ-OFF`    | 0.701 (0.686–0.716) | 0.702 / 0.700 | 0.917 | 9,418 | 2,804      | 0.702     | −0.002 / +0.003  |
| `RECORDED`    | 0.715 (0.701–0.728) | 0.721 / 0.708 | 0.920 | 8,992 | 2,316      | 0.742     | +0.001 / +0.003  |

**Clean, quiet** (60 speakers, 17,130 vowels, 88 % of them measurable)

| Row           | Right (95 %)        | Women / men   | Given | Dots   | Wrong dots | Dot right | Bias women / men |
| ------------- | ------------------- | ------------- | ----- | ------ | ---------- | --------- | ---------------- |
| `TODAY`       | 0.430 (0.411–0.449) | 0.444 / 0.415 | 0.524 | 8,302  | 1,800      | 0.783     | +0.007 / +0.002  |
| `OLD+`        | 0.713 (0.697–0.729) | 0.730 / 0.695 | 0.904 | 14,703 | 3,938      | 0.732     | +0.001 / +0.003  |
| `OLD+-ALL`    | 0.715 (0.699–0.730) | 0.731 / 0.697 | 0.907 | 14,764 | 3,960      | 0.732     | +0.001 / +0.003  |
| `OLD+-FILTER` | 0.497 (0.469–0.524) | 0.517 / 0.475 | 0.597 | 9,620  | 2,122      | 0.779     | +0.011 / −0.001  |
| `NEW`         | 0.730 (0.715–0.745) | 0.744 / 0.715 | 0.912 | 14,570 | 3,578      | 0.754     | −0.001 / +0.003  |
| `NEW-ALL`     | 0.732 (0.717–0.746) | 0.746 / 0.716 | 0.915 | 14,636 | 3,604      | 0.754     | −0.001 / +0.003  |
| `NEW-FILTER`  | 0.506 (0.478–0.534) | 0.525 / 0.485 | 0.596 | 9,479  | 1,858      | 0.804     | +0.009 / −0.002  |
| `NEW-NOLABEL` | 0.388 (0.372–0.404) | 0.402 / 0.372 | 0.915 | 14,636 | 8,785      | 0.400     | −0.005 / +0.041  |
| `READ`        | 0.809 (0.799–0.821) | 0.823 / 0.795 | 0.970 | 15,079 | 2,911      | 0.807     | +0.001 / +0.004  |
| `READ-JUMPS`  | 0.809 (0.798–0.820) | 0.822 / 0.794 | 0.970 | 15,093 | 2,931      | 0.806     | +0.001 / +0.004  |
| `READ-OFF`    | 0.770 (0.758–0.783) | 0.783 / 0.757 | 0.945 | 15,112 | 3,460      | 0.771     | −0.000 / +0.003  |
| `RECORDED`    | 0.797 (0.787–0.807) | 0.811 / 0.783 | 0.951 | 14,698 | 2,731      | 0.814     | +0.000 / +0.003  |

**Clean, noise** (60 speakers, 17,130 vowels, 83 % of them measurable)

| Row                                   | Right (95 %)        | Women / men   | Given | Dots   | Wrong dots | Dot right | Bias women / men |
| ------------------------------------- | ------------------- | ------------- | ----- | ------ | ---------- | --------- | ---------------- |
| `TODAY`                               | 0.406 (0.386–0.427) | 0.421 / 0.390 | 0.498 | 7,496  | 1,702      | 0.773     | +0.006 / −0.005  |
| `OLD+`                                | 0.690 (0.673–0.708) | 0.704 / 0.676 | 0.888 | 14,032 | 4,184      | 0.702     | +0.002 / +0.000  |
| `OLD+-ALL`                            | 0.692 (0.675–0.710) | 0.705 / 0.678 | 0.890 | 14,089 | 4,211      | 0.701     | +0.002 / +0.001  |
| `OLD+-FILTER`                         | 0.497 (0.472–0.522) | 0.517 / 0.475 | 0.603 | 9,439  | 2,357      | 0.750     | +0.007 / −0.011  |
| `NEW`                                 | 0.709 (0.694–0.725) | 0.731 / 0.686 | 0.895 | 13,831 | 3,730      | 0.730     | +0.001 / +0.000  |
| `NEW-ALL`                             | 0.711 (0.696–0.727) | 0.732 / 0.688 | 0.898 | 13,880 | 3,745      | 0.730     | +0.001 / +0.000  |
| `NEW-FILTER`                          | 0.507 (0.482–0.532) | 0.536 / 0.476 | 0.604 | 9,294  | 2,075      | 0.777     | +0.006 / −0.013  |
| `NEW-NOLABEL`                         | 0.377 (0.363–0.391) | 0.393 / 0.360 | 0.898 | 13,880 | 8,505      | 0.387     | +0.001 / +0.048  |
| `READ`                                | 0.793 (0.781–0.805) | 0.815 / 0.770 | 0.963 | 14,395 | 3,117      | 0.783     | +0.001 / +0.004  |
| `READ-JUMPS`                          | 0.793 (0.781–0.805) | 0.815 / 0.770 | 0.963 | 14,416 | 3,141      | 0.782     | +0.001 / +0.005  |
| `READ-OFF`                            | 0.747 (0.734–0.761) | 0.768 / 0.724 | 0.934 | 14,405 | 3,714      | 0.742     | +0.000 / +0.005  |
| `RECORDED`                            | 0.782 (0.770–0.794) | 0.797 / 0.766 | 0.946 | 13,912 | 2,814      | 0.798     | +0.002 / +0.004  |
| `TODAY` against the quiet recording   | 0.341 (0.316–0.367) | 0.368 / 0.313 | 0.469 | 7,496  | 2,337      | 0.688     | +0.012 / +0.017  |
| `OLD+` against the quiet recording    | 0.557 (0.526–0.587) | 0.590 / 0.522 | 0.834 | 14,032 | 5,623      | 0.599     | +0.007 / +0.022  |
| `NEW` against the quiet recording     | 0.570 (0.540–0.600) | 0.611 / 0.528 | 0.840 | 13,831 | 5,228      | 0.622     | +0.007 / +0.022  |
| `NEW-ALL` against the quiet recording | 0.572 (0.541–0.601) | 0.612 / 0.529 | 0.843 | 13,880 | 5,254      | 0.621     | +0.006 / +0.022  |

**Simulated phone** (60 speakers, 17,130 vowels, 79 % of them measurable)

| Row           | Right (95 %)        | Women / men   | Given | Dots   | Wrong dots | Dot right | Bias women / men |
| ------------- | ------------------- | ------------- | ----- | ------ | ---------- | --------- | ---------------- |
| `TODAY`       | 0.259 (0.232–0.284) | 0.265 / 0.251 | 0.348 | 5,121  | 1,595      | 0.689     | +0.001 / −0.007  |
| `OLD+`        | 0.549 (0.516–0.577) | 0.550 / 0.547 | 0.795 | 12,952 | 5,475      | 0.577     | −0.004 / −0.001  |
| `OLD+-ALL`    | 0.552 (0.519–0.580) | 0.554 / 0.549 | 0.799 | 13,053 | 5,532      | 0.576     | −0.004 / −0.001  |
| `OLD+-FILTER` | 0.338 (0.302–0.374) | 0.327 / 0.350 | 0.456 | 7,327  | 2,728      | 0.628     | +0.021 / −0.003  |
| `NEW`         | 0.563 (0.528–0.593) | 0.567 / 0.558 | 0.805 | 12,727 | 5,060      | 0.602     | −0.004 / +0.002  |
| `NEW-ALL`     | 0.565 (0.531–0.595) | 0.570 / 0.560 | 0.809 | 12,828 | 5,120      | 0.601     | −0.004 / +0.002  |
| `NEW-FILTER`  | 0.341 (0.306–0.378) | 0.334 / 0.349 | 0.455 | 7,091  | 2,445      | 0.655     | +0.027 / −0.002  |
| `NEW-NOLABEL` | 0.306 (0.286–0.327) | 0.302 / 0.311 | 0.809 | 12,828 | 8,640      | 0.326     | +0.007 / +0.040  |
| `READ`        | 0.680 (0.648–0.707) | 0.681 / 0.679 | 0.912 | 13,638 | 4,370      | 0.680     | −0.002 / +0.002  |
| `READ-JUMPS`  | 0.677 (0.646–0.705) | 0.678 / 0.675 | 0.909 | 13,630 | 4,393      | 0.678     | −0.003 / +0.003  |
| `READ-OFF`    | 0.625 (0.594–0.652) | 0.620 / 0.630 | 0.868 | 13,663 | 5,082      | 0.628     | −0.002 / +0.002  |
| `RECORDED`    | 0.691 (0.664–0.715) | 0.691 / 0.691 | 0.912 | 13,356 | 3,969      | 0.703     | −0.001 / +0.000  |

**Free** (34 speakers, 4,896 vowels, 86 % of them measurable)

| Row           | Right (95 %)        | Women / men   | Given | Dots  | Wrong dots | Dot right | Bias women / men |
| ------------- | ------------------- | ------------- | ----- | ----- | ---------- | --------- | ---------------- |
| `TODAY`       | 0.218 (0.191–0.247) | 0.212 / 0.223 | 0.335 | 1,791 | 838        | 0.532     | +0.014 / −0.001  |
| `OLD+`        | 0.447 (0.418–0.476) | 0.458 / 0.438 | 0.732 | 4,408 | 2,427      | 0.449     | −0.002 / −0.004  |
| `OLD+-ALL`    | 0.452 (0.424–0.480) | 0.461 / 0.444 | 0.741 | 4,511 | 2,492      | 0.448     | −0.002 / −0.003  |
| `OLD+-FILTER` | 0.313 (0.280–0.345) | 0.313 / 0.313 | 0.477 | 2,756 | 1,368      | 0.504     | +0.016 / −0.009  |
| `NEW`         | 0.496 (0.460–0.531) | 0.504 / 0.490 | 0.750 | 4,282 | 2,058      | 0.519     | +0.002 / −0.002  |
| `NEW-ALL`     | 0.504 (0.467–0.540) | 0.510 / 0.500 | 0.763 | 4,449 | 2,157      | 0.515     | +0.003 / −0.001  |
| `NEW-FILTER`  | 0.341 (0.305–0.376) | 0.338 / 0.343 | 0.479 | 2,675 | 1,133      | 0.576     | +0.016 / −0.002  |
| `NEW-NOLABEL` | 0.306 (0.283–0.330) | 0.314 / 0.300 | 0.763 | 4,449 | 3,040      | 0.317     | +0.004 / +0.028  |
| `READ`        | 0.655 (0.624–0.686) | 0.665 / 0.648 | 0.867 | 4,396 | 1,552      | 0.647     | +0.003 / +0.002  |
| `READ-JUMPS`  | 0.650 (0.619–0.680) | 0.661 / 0.642 | 0.863 | 4,392 | 1,574      | 0.642     | +0.002 / +0.004  |
| `READ-OFF`    | 0.587 (0.549–0.623) | 0.612 / 0.567 | 0.818 | 4,443 | 1,872      | 0.579     | +0.004 / +0.004  |
| `RECORDED`    | 0.670 (0.643–0.694) | 0.680 / 0.662 | 0.882 | 4,269 | 1,407      | 0.670     | +0.003 / +0.004  |

- **Free speech without the speakers who talked with an explore speaker:** right 0.52 (all: 0.496). They did not help the result.
- **Filtering running speech as well** would make dots somewhat better (phone 0.707 instead of 0.660 right) and lose over a third of them. It also splits the sexes: women read too bright, men too dark.
- **Following the known text** is as good as the recorded path or better (0.750 against 0.715 on phones). It is worth a study for reading aloud.

## By vowel (`NEW`)

Share right; then, of the vowels given a value, mean error and the shares more than 5 % too dark and too bright.

| Vowel       | Phone                    | Clean, quiet             | Clean, noise             | Free                     |
| ----------- | ------------------------ | ------------------------ | ------------------------ | ------------------------ |
| ah (father) | 0.67; +0.007, 8 %, 14 %  | 0.75; +0.005, 7 %, 10 %  | 0.73; +0.006, 7 %, 10 %  | 0.43; +0.036, 11 %, 28 % |
| a (cat)     | 0.66; +0.011, 12 %, 16 % | 0.76; +0.001, 8 %, 9 %   | 0.74; +0.005, 7 %, 11 %  | 0.52; +0.032, 10 %, 24 % |
| u (cup)     | 0.59; −0.001, 15 %, 14 % | 0.69; +0.001, 12 %, 12 % | 0.67; +0.000, 12 %, 12 % | 0.50; −0.011, 20 %, 15 % |
| aw (law)    | 0.52; −0.009, 23 %, 14 % | 0.73; −0.010, 12 %, 8 %  | 0.69; −0.009, 14 %, 8 %  | 0.35; −0.007, 28 %, 17 % |
| e (bed)     | 0.70; +0.005, 9 %, 14 %  | 0.75; +0.005, 8 %, 12 %  | 0.75; +0.005, 8 %, 11 %  | 0.50; +0.018, 12 %, 23 % |
| er (bird)   | 0.60; −0.031, 20 %, 9 %  | 0.76; −0.008, 10 %, 7 %  | 0.75; −0.006, 9 %, 7 %   | 0.39; −0.042, 30 %, 17 % |
| i (sit)     | 0.63; −0.007, 17 %, 11 % | 0.70; +0.000, 11 %, 12 % | 0.68; −0.002, 13 %, 11 % | 0.52; −0.010, 19 %, 11 % |
| ee (see)    | 0.78; +0.001, 7 %, 7 %   | 0.86; +0.003, 4 %, 6 %   | 0.82; +0.003, 5 %, 7 %   | 0.66; +0.007, 5 %, 12 %  |
| oo (book)   | 0.48; −0.021, 30 %, 12 % | 0.59; −0.009, 21 %, 12 % | 0.63; −0.009, 19 %, 10 % | 0.32; −0.016, 38 %, 17 % |
| oo (moon)   | 0.50; −0.015, 22 %, 11 % | 0.65; −0.018, 17 %, 8 %  | 0.60; −0.019, 21 %, 11 % | 0.40; −0.038, 33 %, 11 % |

"er", "oo" and "aw" lean dark; in free speech "ah" and "a" lean bright.

## Held vowels

Share of the hold shown, and in brackets the share shown with a value over 5 % off.

| Holds                    | Vowel | Everything  | Halves agree | **Shown (halves agree, not "aw")** | Today's rule and labeller |
| ------------------------ | ----- | ----------- | ------------ | ---------------------------------- | ------------------------- |
| 5 s alone                | "ah"  | 0.99 (0.18) | 0.70 (0.06)  | **0.69 (0.05)**                    | 0.04 (0.00)               |
| 5 s alone                | "ee"  | 1.00 (0.00) | 0.78 (0.00)  | **0.78 (0.00)**                    | 0.05 (0.00)               |
| 5 s alone                | "oo"  | 1.00 (0.61) | 0.20 (0.12)  | **0.08 (0.00)**                    | 0.01 (0.00)               |
| 5 s after sentences      | "ah"  | 1.00 (0.12) | 0.72 (0.06)  | **0.72 (0.06)**                    | 0.20 (0.00)               |
| 5 s after sentences      | "ee"  | 1.00 (0.00) | 0.77 (0.00)  | **0.77 (0.00)**                    | 0.20 (0.00)               |
| 5 s after sentences      | "oo"  | 1.00 (0.77) | 0.21 (0.14)  | **0.08 (0.02)**                    | 0.07 (0.01)               |
| as recorded (not judged) | "ah"  | 0.97 (0.20) | 0.71 (0.08)  | **0.70 (0.07)**                    | 0.26 (0.01)               |
| as recorded (not judged) | "ee"  | 0.97 (0.00) | 0.81 (0.00)  | **0.81 (0.00)**                    | 0.43 (0.00)               |
| as recorded (not judged) | "oo"  | 0.97 (0.50) | 0.22 (0.10)  | **0.17 (0.04)**                    | 0.07 (0.01)               |

The rule hides nearly all of the wrong "oo", as on explore. A held "oo" stays mostly blank. A held "aw" is never shown; no recording here has one.

## Predictions against outcomes

|                                              | Expected                           | Came out                      |                                  |
| -------------------------------------------- | ---------------------------------- | ----------------------------- | -------------------------------- |
| `NEW` right: clean quiet / noise / sim       | 0.74 / 0.72 / 0.59 (± 0.03)        | 0.730 / 0.709 / 0.563         | yes                              |
| `NEW` right: phone / free                    | 0.63 / 0.53 (± 0.04)               | 0.633 / 0.496                 | yes                              |
| dot right: phone / clean / noise / free      | 0.65 / 0.75 / 0.73 / 0.53 (± 0.03) | 0.660 / 0.754 / 0.730 / 0.519 | yes                              |
| `NEW` − `OLD+`: phone / free                 | +0.05 / +0.05                      | +0.053 / +0.049               | yes                              |
| `RECORDED` right: clean quiet / phone / free | 0.81 / 0.74 / 0.70                 | 0.797 / 0.715 / 0.670         | each 0.01 to 0.03 lower          |
| `READ` − `RECORDED`: clean quiet / phone     | within ± 0.03                      | +0.012 / +0.035               | **phone: no**, reading is better |
| held "oo" shown                              | 0.03 to 0.12                       | 0.083 / 0.081                 | yes                              |
| core holds in phone and clean                | 75 %                               | held                          |                                  |
| core holds in free                           | 65 %                               | held, barely                  |                                  |
| V3 in phone                                  | 95 %                               | held                          |                                  |
| V6, V8 and V9                                | 75 %                               | held                          |                                  |
| the new labeller goes in                     | 70 %                               | it does                       |                                  |

## Limits

Those of the registration, its amendments and its note hold. The main ones: "right" is agreement with our own measurement, not with a person's real resonance; the labels come from one aligner, which also trained the labeller; 34 speakers of free speech support no claim about any one accent; the held voices are German speakers in a clinic; the delay was measured only on the synthetic test recording (`livevowel.test.ts`, blocks of 0.1 s): half of the values come within 0.46 s of the vowel's end, the slowest after 0.60 s. Not measured on a device.

## In the app

`crates/align/models/livevowel3.bin` is served as `data/livevowel.bin` in place of the first labeller, behind the calls that were there. Resonance stays `available: false` and no screen loads it, so nobody downloads it yet. The display rule is `isShown` (`app/src/lib/livevowel.ts`). The first labeller stays in the repository as the baseline of the studies. `LiveResonance`, the older average over 10 s, was checked with the first labeller only.

## Note (2026-12-23): two input files moved

`data/validation/groups_commonvoice.json` and `data/validation/results/cv_validation.json`, read by the speaker check of the registration ("Same voice under two ids", run 51241658372), are now in the private repository. The originals stand at commit fe56eb7. `bench/livevowel/w3_groups.py` and `.github/workflows/live-vowel3.yml` now read them there, so these two differ from the git objects in `w3_frozen.json`, which is unchanged; the frozen versions are at the same commit. All four arms had been scored before. No result changes and nothing was run again.
