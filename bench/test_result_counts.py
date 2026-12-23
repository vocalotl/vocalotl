"""Tries to work out a group of under 10 Common Voice speakers from the committed results pages:
python3 -I bench/test_result_counts.py
The attack is the one of livebreath5/test_counts5.py: a count rounded down to tens may be any of ten, a count in the open is what it
says; a part and its whole give the rest; a share of people must be a whole number of them. A group that is 1 to 9 in every number that
fits is a leak. COUNTS_ROOT=DIR reads the pages of another tree (an old commit, say) instead of this one."""

import os, re, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "livebreath5"))
import test_counts5 as T  # noqa: E402

ROOT = os.environ.get("COUNTS_ROOT") or os.path.dirname(HERE)
N = r"(under 10|\d+)"
ROUNDED = re.compile(r'rounded down to tens|in tenths|"under 10"')


def options(x, rounded):
    if x == "under 10":
        return range(10)
    n = int(x)
    return range(n, n + 10) if rounded and n % 10 == 0 else range(n, n + 1)


def parts(label, part, whole):
    """A leak if the part, or what it leaves of the whole, is 1 to 9 whatever the true numbers are."""
    fit = [(a, b - a) for b in whole for a in part if a <= b]
    return (
        T.hidden(label, fit, ("counted", "left out"))
        if fit
        else [f"{label}: more than the whole"]
    )


def count(label, x):
    return [label] if x != "under 10" and 0 < int(x) < 10 else []


def shares(label, sizes, printed, tenths=False):
    def holds(j, n):
        for x in printed:
            if not x[0].isdigit():
                if not T.fits(x, j / n):
                    return False
            elif (
                abs(j / n * 100 - float(x))
                > (5 if tenths else 0.5 * 10 ** -len(x.partition(".")[2])) + 1e-9
            ):
                return False
        return True

    fit = T.fitting(sizes, holds)
    return T.hidden(label, fit, ("these", "the rest"))


def of_checked(label, row, rounded):
    """A band-limit row: versions, the share the check ran on, then shares of those it ran on."""
    versions, ran, *rest = [x.strip().rstrip("%") for x in row.split("|") if x.strip()]
    whole = options(versions, rounded)
    checked = {
        j for j, _ in T.fitting(whole, lambda j, n: not shares_disagree(ran, j / n))
    }
    found = shares(f"{label} ran on", whole, [ran])
    for x in rest:
        found += shares(f"{label} {x}", sorted(checked), [x])
    return found, 1 + len(rest)


def shares_disagree(x, share):
    if not x[0].isdigit():
        return not T.fits(x, share)
    return abs(share * 100 - float(x)) > 0.5 * 10 ** -len(x.partition(".")[2]) + 1e-9


def column(text, heads):
    """(row label, cell) under a table heading in `heads`."""
    at = []
    for l in text.splitlines():
        if not l.startswith("|"):
            at = []
            continue
        c = [x.replace("*", "").strip() for x in l.strip().strip("|").split("|")]
        if not at:
            at = [i for i, x in enumerate(c) if x in heads] or [-1]
        elif not set(l) <= set("|-: "):
            yield from ((c[0] or c[1], c[i]) for i in at if i >= 0)


# What each page says about people: "of" (pattern, whole) the groups are parts of the whole (None: only the group itself);
# "col" (headings, whole) the same for a table's column; "share" (pattern) a group's size, then one share of it.
ONE, D, B = None, "docs/research/", "bench/"
CV = r"\| Common Voice \(browser, own devices\) \| "
PAGES = {
    D + "live-breath4-results.md": [
        ("col", ("Speakers",), 160),
        ("of", rf"(?m)^- Room changes: {N} of 160 in rooms and {N}", 160),
        ("of", rf"Under breaths: {N},.*?People who rarely pause: {N},", 160),
        ("of", rf"- Clean speech: {N} without", 160),
        (
            "of",
            rf"rarely pause[^|\n]*\({N} speakers\)|\| room, people who rarely pause \| {N} \|",
            ONE,
        ),
        (
            "share",
            r"\| (?:\*\*A\d\*\*)? *\|[^|]*\|[^|0-9]*(\d+) \| (under \d+|\d+\.\d|\d+) \| (under \d+|\d+\.\d|\d+) \| (?:35|15) \| pass",
        ),
    ],
    D + "live-breath-noise-real-results.md": [
        ("of", rf"\| (?:V60|R\d) \| {N} of (?:24|80) \|", ONE),
        ("col", ("not set in 30 s", "not cleared", '"Too noisy" before the rise'), ONE),
    ],
    D + "live-octave-ref-breath-floor-results.md": [
        ("of", rf"{N} with a saved take", 80),
        ("of", rf"over (?:n = )?{N} speakers", 80),
    ],
    D + "live-vq-phone-results.md": [
        ("of", rf"Australian {N}", ONE),
        ("of", rf"South Asian {N}", ONE),
        ("of", rf"for \*\*{N}\*\* speakers", 80),
        ("of", rf"saved breathiness for \*\*{N}\*\*", 80),
    ],
    D + "live-vq-gate-results.md": [
        ("of", rf"South Asian {N}, other", ONE),
        ("of", rf", other {N}\.", ONE),
        ("of", rf"for \*\*{N}\*\* of 80", 80),
    ],
    D + "live-vowels-2-results.md": [("of", rf"phone {N} of 60", 60)],
    D + "live-vowels-phone-free-results.md": [
        ("of", rf"`APP` {N} of 60", 60),
        ("of", rf"dropping {N} speaker", ONE),
    ],
    D + "map-dimensions-results.md": [
        ("of", rf"dev\.chg {N}", ONE),
        (
            "pairs",
            rf"Common Voice {N} F, {N} M speakers in the phase \({N} F and {N} M",
        ),
        ("of", rf"{N} F and (?:{N}-)?{N} M (?:device-change )?pairs", ONE),
    ],
    D + "map-dimensions-2-results.md": [
        ("of", rf"k = 3 in F: {N} speakers", ONE),
        ("of", rf"there are {N}\)", ONE),
        ("of", rf"F {N} / {N} / {N}, M", ONE),
        (
            "pairs",
            rf"at least 2 / 3 / 4 usable sessions: F \d+ / \d+ / \d+, M {N} / \d+ / \d+.*?F {N} / .*?M {N} /",
        ),
    ],
    D + "voice-quality-comparison-results.md": [
        ("col", ("F", "M"), "pairs"),
        ("of", rf"Speakers with output: {N} ", ONE),
    ],
    D + "cue-repeatability-results.md": [("col", ("F", "M"), "pairs")],
    D + "vq-device-diagnosis.md": [
        ("phase", rf"CPPS {N} F / {N} M", D + "voice-quality-comparison-results.md")
    ],
    D + "rejection-rate-results.md": [
        (
            "of",
            CV
            + rf"{N} \| {N} \|[^|]*\|[^|]*\| {N} \| {N} \| {N} \| {N} \| {N} \| {N} \|",
            ONE,
        ),
        ("pairs", rf"{N} dev speakers (?:were listed and {N}|have a take)"),
        ("of", rf"{N}(?: listed)? speakers had no session", ONE),
    ],
    D + "band-limit-results.md": [
        (
            "checked",
            r"(?m)^\| [^|]+\| Common Voice \|((?: (?:under 5%|over 95%|[\d.]+%?) \|)+)$",
        )
    ],
    D + "pitch-sdc-dev-results.md": [
        ("of", rf"malays-80cb1833 {N}\)", ONE),
        ("of", rf"Missing: {N} speakers?", ONE),
        ("share", r"real sequences only: (\d+) speakers .*?\| (under 5|[\d.]+)%"),
    ],
    D + "pitch-sdc-locked-results.md": [
        ("of", rf"\(F {N}, M {N}\)", ONE),
        ("of", rf"\| F \(descriptive\) \|[^|]*\(n {N}\)", ONE),
        ("of", rf"{N} of (?:the )?\d+ (?:locked )?pairs", ONE),
        ("of", rf"{N} F speakers", ONE),
    ],
    B + "RESULTS_v3.md": [("of", rf"cross-session SDC \(n {N}", 30)],
    B + "livebreath4/results/power.txt": [
        (
            "late",
            r"(?m)^A[128] (?:set|cleared) later .*?n~(\d+) .*?(?:mean \+|share )(under 5|[\d.]+)",
        )
    ],
    B + "livebreath4/results/power_amended.txt": [
        (
            "late",
            r"(?m)^A[128] (?:set|cleared) later .*?n~(\d+) .*?(?:mean \+|share )(under 5|[\d.]+)",
        )
    ],
    **{
        B + f"livebreath4/results/explore_{x}.txt": [
            ("of", rf"\(speakers {N}\)", 80),
            ("blocks",),
        ]
        for x in "a_first_grid b_second_grid c_new_noise d_breaths e_quiet_tail f_quiet_tail_20s g_amended_rule".split()
    },
    **{
        B + f"m3/results/{x}.txt": [("sexes",), ("bins",)]
        for x in "dev_v21 dev_v3 dev_v3_selected dev_v3_challenger".split()
    },
    B + "m3/results/dev_v3_round2.txt": [
        ("of", rf"(?m)^    age band +eighties +{N}", ONE)
    ],
    B + "m3/results/locked/test1_locked_fold.txt": [("sexes",)],
}


def late_blocks(page, text, rounded):
    """The explore files' blocks of people who were late: a row is a share of the block's speakers."""
    found, size, seen = [], None, 0
    for l in text.splitlines():
        m = re.match(r"(?:set|clear) late .*\(speakers (\d+)\)", l)
        if m:
            size = m[1]
            continue
        r = size and re.match(
            r"  \S+\s+(under 5|over 95|-|\d+|[01]\.\d{3})(?: [01]\.\d{3})?$", l
        )
        if not r:
            size = None
            continue
        x, seen = r[1], seen + 1
        if x == "-":
            continue
        if "." in x:
            found += shares(
                f"{page}: late {x} of {size}",
                options(size, rounded),
                [f"{float(x) * 100:.1f}"],
            )
        else:
            # a whole number here is a share to the nearest ten
            found += shares(
                f"{page}: late {x} of {size}",
                options(size, rounded),
                [x],
                tenths=x.isdigit(),
            )
    return found, seen


def attack(page, rule, text, read):
    """(leaks, how many places the rule looked at)"""
    rounded = bool(ROUNDED.search(text))
    kind, found, seen = rule[0], [], 0
    if kind == "of":
        for m in re.finditer(rule[1], text):
            for x in (x for x in m.groups() if x is not None):
                seen += 1
                if rule[2] is None:
                    found += count(f"{page}: {m[0][:60]!r}", x)
                else:
                    found += parts(
                        f"{page}: {m[0][:60]!r}", options(x, rounded), [rule[2]]
                    )
    elif kind == "pairs":
        for m in re.finditer(rule[1], text, re.S):
            g = [x for x in m.groups() if x is not None]
            seen += 1
            found += [e for x in g for e in count(f"{page}: {m[0][:60]!r}", x)]
            half = len(g) // 2
            for a, b in zip(g[:half], g[half:]):
                if len(g) % 2 == 0:
                    found += parts(
                        f"{page}: {a} and {b}", options(b, rounded), options(a, rounded)
                    )
    elif kind == "col":
        whole = rule[2]
        for label, cell in column(text, rule[1]):
            if whole == "pairs":
                m = re.match(rf"{N}(?:,|$)", cell)
                if not (m and label.startswith(("pairs with", "speakers with"))):
                    m = label.startswith("speakers with") and re.match(rf"{N} /", cell)
                if m:
                    seen += 1
                    found += count(f"{page}: {label}: {m[1]}", m[1])
                continue
            for x in re.findall(N, cell):
                seen += 1
                found += (
                    count(f"{page}: {label}", x)
                    if whole is None
                    else parts(f"{page}: {label}", options(x, rounded), [whole])
                )
    elif kind == "phase":
        other = read(rule[2])
        m = re.search(r"Speakers with output: \d+ \(F (\d+), M (\d+)\)", other)
        for a in re.finditer(rule[1], text):
            for i in (1, 2):
                seen += 1
                found += parts(
                    f"{page}: {a[0]}",
                    options(a[i], rounded),
                    options(m[i], bool(ROUNDED.search(other))),
                )
    elif kind == "share":
        for m in re.finditer(rule[1], text):
            seen += 1
            # the second number, where there is one, is the upper bound, not the share
            found += shares(f"{page}: {m[0][:70]!r}", options(m[1], rounded), [m[2]])
    elif kind == "checked":
        for m in re.finditer(rule[1], text):
            got, n = of_checked(f"{page}: {m[0][:60]!r}", m[1], rounded)
            found, seen = found + got, seen + n
    elif kind == "late":
        for m in re.finditer(rule[1], text):
            seen += 1
            x = m[2]
            tenths = x.isdigit()
            if "." in x:
                x = f"{float(x) * 100:.1f}"
            found += shares(
                f"{page}: {m[0][:60]!r}", options(m[1], rounded), [x], tenths
            )
    elif kind == "blocks":
        found, seen = late_blocks(page, text, rounded)
    elif kind == "sexes":
        for m in re.finditer(rf"(?m)^    (\S.*?)  +{N} +{N} +{N}  ", text):
            seen += 1
            found += [
                e for x in m.groups()[1:] for e in count(f"{page}: group {m[1]}", x)
            ]
        for m in re.finditer(r"(?m)^    (\S+) +(\d+)  \(fewer than", text):
            if m[1] != "vctk":
                seen += 1
                found += count(f"{page}: group {m[1]}", m[2])
    elif kind == "bins":
        for block in re.findall(r"(?m)^Reliability \(CV.*\n.*\n((?: +\d.*\n)+)", text):
            for l in block.splitlines():
                _, n, _, obs = l.split()[:4]
                seen += 1
                if obs != "-":
                    found += shares(
                        f"{page}: bin of {n} observed {obs}",
                        options(n, False),
                        [f"{float(obs) * 100:.1f}"],
                    )
    return found, seen


def leaks(root):
    def read(page):
        with open(os.path.join(root, page), encoding="utf-8") as f:
            return f.read()

    out = {}
    for page, rules in PAGES.items():
        text = read(page)
        got = [attack(page, r, text, read) for r in rules]
        out[page] = [e for f, _ in got for e in f], sum(s for _, s in got)
    return out


class Pages(unittest.TestCase):
    def test_nothing_small_can_be_worked_out(self):
        for page, (found, seen) in leaks(ROOT).items():
            with self.subTest(page):
                self.assertGreater(seen, 0)
                self.assertEqual(found, [])

    def test_the_attack_works(self):
        run = lambda rule, text: attack("x", rule, text, None)[0]
        note = "rounded down to tens\n"
        # printed, and what a whole leaves; a rounded part hides it
        self.assertTrue(run(("of", rf"phone {N} of 60", 60), "phone 58 of 60"))
        self.assertEqual(
            run(("of", rf"phone {N} of 60", 60), note + "phone 50 of 60"), []
        )
        self.assertTrue(
            run(
                ("col", ("Speakers",), 160),
                "| a | Speakers |\n|---|---|\n| b | 159 |\n",
            )
        )
        # an exact group beside an exact share
        rule = ("share", r"(\d+) takes, (under 5|[\d.]+)%")
        self.assertTrue(run(rule, "516 takes, 1.0%"))
        self.assertEqual(run(rule, note + "510 takes, under 5%"), [])
        rows = "set late x (speakers 75): share\n  V60  0.027 0.162\n"
        self.assertTrue(attack("x", ("blocks",), rows, None)[0])


if __name__ == "__main__":
    unittest.main()
