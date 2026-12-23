"""Tries to work out a group of under 10 speakers from everything the round prints, on made-up speakers:
python3 -I bench/livebreath5/test_counts5.py
The attack holds the tables of 240 speakers, of 80 others and of all 320 side by side, as the explore runs do. For every row it lists the
counts that agree with what is printed: a count rounded down to tens may be any of ten; women and men make up all, the 240 and the 80 the
320; a share of people must be a whole number of them; the mean of all lies between those of women and men by their numbers. A group found
exactly, counted or left out, of under 10 is a leak. `attack` also takes printed files: test_counts5.py 80=DIR 240=DIR 320=DIR.
`outcomes` tries the same for how many people were late, on the results document: from the group's size, the share in every table and the
bound of the share. There it is a leak when every number that fits is 1 to 9. The tables of the frozen program are not held to this."""

import contextlib, io, os, random, re, sys, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import criteria5 as C  # noqa: E402
import dots5 as D  # noqa: E402
import reso5  # noqa: E402
import score5 as S  # noqa: E402
import test_score5 as T  # noqa: E402

COUNT = r"(?:under 10|\d+)"
CELL = re.compile(rf"(?:([-+]\d+\.\d+) \+-\d+\.\d+ )?\(\s*({COUNT})\)")
TAIL = re.compile(rf"; ({COUNT})$|\s({COUNT}) speakers\b")
# the rows of the rules table and of the criteria that are of the same people
SAME = {"set late, change ": "A1 set later than 20 s or never, ", "clear late, change ": "A4 cleared later than 20 s or never, "}  # fmt: skip


def rows(text):
    """{label: (counts as printed, means, shares of people as (value, printed decimals of the share))}"""
    out = {}
    for l in text.splitlines():
        cells = CELL.findall(l)
        tail = TAIL.search(l)
        if cells:
            label, counts = l[: CELL.search(l).start()], [c[1] for c in cells]
        elif tail:
            label, counts = re.split(r":|  ", l)[0], [tail[1] or tail[2]]
        else:
            continue
        means = [float(c[0]) for c in cells if c[0]]
        shares = []
        if " late, " in label:
            shares = [(float(x) / 100, len(x.partition(".")[2]) + 2) for x in re.findall(r"([\d.]+)%", l)]  # fmt: skip
        elif m := re.search(r"mean \+([\d.]+)  share", l):
            shares = [(float(m[1]), len(m[1].partition(".")[2]))]
        label = label.strip()
        for a, b in SAME.items():
            label = label.replace(a, b)
        if label in out:  # the same people again: what both say holds
            out[label][2].extend(shares)
        else:
            out[label] = (counts, means, shares)
    return out


def attack(texts):
    """[what was worked out] from {number of speakers: text}."""
    table = {n: rows(t) for n, t in texts.items()}
    printed = [x for t in table.values() for c, _, _ in t.values() for x in c]
    exact = any(x.isdigit() and int(x) % 10 for x in printed)

    def options(x, of):
        if x == "under 10":
            return set(range(10))
        return {int(x)} if exact else set(range(int(x), min(int(x) + 9, of) + 1))

    found, alls = [], {}
    for n, t in table.items():
        for label, (counts, means, shares) in t.items():
            everyone = options(counts[0], n)
            for v, d in shares:
                everyone = {k for k in everyone if any(round(j / k, d) == v for j in range(k + 1))}  # fmt: skip
            if len(counts) >= 3 and len(means) >= 3:
                a, f, m = means[:3]
                pairs = [
                    (x, y)
                    for x in options(counts[1], n // 2)
                    for y in options(counts[2], n // 2)
                    if x + y in everyone and abs((x * f + y * m) / (x + y) - a) <= 0.015
                ]
                everyone = {x + y for x, y in pairs}
                for i, who in enumerate(("women", "men")):
                    found += small(f"{n} {label}, {who}", {p[i] for p in pairs}, n // 2)
            alls[n, label] = everyone
    # the 240 and the 80 are the 320
    for label in {l for _, l in alls}:
        trio = [alls.get((n, label), set(range(n + 1))) for n in (240, 80, 320)]
        fit = [(a, b) for a in trio[0] for b in trio[1] if a + b in trio[2]]
        for n, group in (
            (240, {a for a, _ in fit}),
            (80, {b for _, b in fit}),
            (320, {a + b for a, b in fit}),
        ):  # fmt: skip
            found += small(f"{n} {label}", group, n)
    return found + places(texts)


def small(what, options, of):
    if len(options) != 1:
        return []
    n = next(iter(options))
    return [what] if 0 < n < 10 or 0 < of - n < 10 else []


def places(texts):
    """By-place rows may hold no count, and no share of people finer than a tenth."""
    names = {c["rec"] for u in made(24, 0) for c in u["conds"].values() if c["rec"]}
    names |= {"DKITCHEN", "DLIVING", "DWASHING", "OOFFICE", "STRAFFIC", "OHALLWAY", "NPARK", "NRIVER", "SPSQUARE", "TMETRO", "OMEETING", "PCAFETER", "PRESTO", "PSTATION", "SCAFE", "NFIELD", "TBUS", "TCAR"}  # fmt: skip
    found = []
    for n, text in texts.items():
        for l in text.splitlines():
            w = l.split()
            if not w or w[0] not in names:
                continue
            late = [x.split()[3] for x in l.split("|")[1:]]
            if (
                re.match(r"\S+\s+\d+( |$)", l)
                or CELL.search(l)
                or "under 10" in l
                or any(x.isdigit() and int(x) % 10 for x in late)
            ):  # fmt: skip
                found.append(f"{n} {w[0]}")
    return found


def made(n, seed):
    """Speakers with rare gaps: figures some few lack, places some few had, a few who are late."""
    rng = random.Random(seed)
    us = T.Criteria().units(n)
    few = lambda k: set(rng.sample(range(n), k))
    lack = {k: (few(rng.randint(1, 9)), few(rng.randint(1, 9)), few(rng.randint(1, 4))) for k in S.KINDS}  # fmt: skip
    for i, u in enumerate(us):
        for c, x in u["conds"].items():
            k = c.split()[-1] if c.startswith("change") else c.split()[0]
            x["rec"] = {"room": f"ROOM{min(i % 14, rng.randrange(14))}", "babble": f"CAFE{i % 5}"}.get(k, "")  # fmt: skip
            if k not in lack:
                continue
            no_dots, not_loud, is_late = lack[k]
            x["dot_off"] = [[v * 0 if i in no_dots else v + rng.gauss(0, 0.2) * (j % 2) for j, v in enumerate(d)] for d in x["dot_off"]]  # fmt: skip
            shift = rng.gauss(0.004 if u["sex"] == "F" else 0.012, 0.01)
            for name, r in x["rules"].items():
                for part in r["dots"]:
                    r["dots"][part] = [0 if i in no_dots else 40, 40 * shift, 40, 0, 0 if i in no_dots else 30, 30 * shift]  # fmt: skip
                if "set_s" in r:
                    r["loud_db"] = 25.0 if i in not_loud else 18.0
                    r["set_s"] = None if i in is_late and name != C.OLD else r["set_s"]
        u["conds"]["room 20"]["rec"] = u["conds"]["change room"]["rec"]
        u["conds"]["babble 20"]["rec"] = u["conds"]["change babble"]["rec"]
    return us


def tables(us):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        for name in C.VERDICTS:
            rules = C.RULES_OF[name]
            C.judge([u | {"conds": {k: c | {"rules": {r: c["rules"][r] for r in rules}} for k, c in u["conds"].items()}} for u in us], name)  # fmt: skip
        C.power(us, 5)  # has the resonance tables too
        S.show_rules(us)
        S.show_places(us)
        S.show_off(us)
    return out.getvalue()


KINDS4 = ("rooms", "voices", "hum", "tone")
RESULTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../docs/research/live-breath5-results.md")  # fmt: skip


def fits(printed, share):
    """Whether `share` may be printed so, whichever way a half is rounded."""
    word, _, x = printed.rpartition(" ")
    if word == "under":
        return share < float(x) / 100
    if word == "over":
        return share > float(x) / 100
    assert not word, printed
    return abs(share * 100 - float(x)) <= 0.5 + 1e-9


def outcomes(doc):
    """[what was worked out] about how many people were late, or were not, from the tables of a results document."""
    size, said, bound, section = {}, {}, {}, None
    for l in doc.splitlines():
        c = [x.replace("**", "").strip() for x in l.strip().strip("|").split("|")]
        if len(c) == 8:
            if c[0] or c[1]:
                section = c[0] if "20 s or never" in c[1] else None
            if section:
                who = section, c[2]
                size[who] = int(c[3])
                said.setdefault((*who, "R"), []).append(c[4])
                bound[(*who, "R")] = c[5]
        elif c[0].startswith("Later than 20 s"):
            for rule, cell in zip(("V60", "N2", "R"), c[1:]):
                for k, x in zip(KINDS4, cell.split(";")):
                    said.setdefault(("A1", k, rule), []).append(x.strip())
        elif c[0].startswith("People who rarely pause: late"):
            size["A1", "rarely"] = 210
            for rule, x in zip(("V60", "N2", "R"), c[1:]):
                said["A1", "rarely", rule] = [x]
    found = []
    for (a, k, rule), shares in said.items():
        n0 = size[a, k]
        fit = fitting(
            range(n0, min(n0 + 9, C.N_CONFIRM) + 1),
            lambda j, n: all(fits(x, j / n) for x in shares)
            and ((a, k, rule) not in bound or fits(bound[a, k, rule], C.value("share", [1] * j + [0] * (n - j)))),
        )  # fmt: skip
        found += hidden(f"{a} {k} {rule}", fit, ("late", "not late"))
    return found, len(said)


def fitting(sizes, holds):
    """[(in, out)] for every group of one of the sizes and every part of it that agrees with what is printed."""
    return [(j, n - j) for n in sizes for j in range(n + 1) if holds(j, n)]


def hidden(label, fit, names):
    """A side of the group that is 1 to 9 in every number that fits."""
    assert fit, label
    return [
        f"{label}, {w}" for i, w in enumerate(names) if all(0 < x[i] < 10 for x in fit)
    ]


class Outcomes(unittest.TestCase):
    def test_the_results_document(self):
        with open(RESULTS, encoding="utf-8") as f:
            found, n = outcomes(f.read())
        self.assertEqual((found, n), ([], 20))

    def test_the_attack_works(self):
        row = "| **A1** | Set later than 20 s or never, % | rooms | 200 | {} | {} | 25 | pass |\n"  # fmt: skip
        side = "| Later than 20 s or never, % | 50 | 20 | {} |\n"
        got = lambda *x: outcomes(row.format(*x[:2]) + side.format(x[2]))[0]
        self.assertEqual(got("under 5", "under 10", "under 5"), [])
        self.assertEqual(got("7", "10", "7"), [])
        # a half rounded both ways, a share with its bound, and the few who were not late
        self.assertEqual(got("5", "under 10", "4"), ["A1 rooms R, late"])
        self.assertEqual(got("under 5", "5", "under 5"), ["A1 rooms R, late"])
        self.assertEqual(got("97", "99", "97"), ["A1 rooms R, not late"])


class Counts(unittest.TestCase):
    def test_nothing_small_can_be_worked_out(self):
        for seed in range(4):
            a, b = made(240, seed), made(80, 100 + seed)
            texts = {240: tables(a), 80: tables(b), 320: tables(a + b)}
            self.assertGreater(sum(len(rows(t)) for t in texts.values()), 300)
            self.assertEqual(attack(texts), [])

    def test_the_attack_works(self):
        a, b = made(240, 1), made(80, 101)
        # exact counts, as before
        with mock.patch.object(S, "people", lambda n: "under 10" if n < 10 else str(n)):
            got = attack({240: tables(a), 80: tables(b), 320: tables(a + b)})
        self.assertGreater(len(got), 30)
        # one share of people to four decimals is enough
        row = "A1 set later than 20 s or never, babble      70 speakers  mean +0.0128  share +0.0600"  # fmt: skip
        self.assertEqual(len(attack({80: row})), 1)
        self.assertEqual(attack({80: row.replace("0.0128", "0.01")}), [])
        # one sex hidden by hand, both others exact
        self.assertEqual(len(attack({80: "ROOM1  25 | 0 0 0 30 12.0\nCAFE1 | 0 0 0 33 12.0"})), 2)  # fmt: skip
        # the two sets apart from the whole
        self.assertIn("80 x", attack({240: "x (233)", 320: "x (307)"}))

    def test_the_older_labellers_table(self):
        by = {"all": [0.01] * 20, "F": [0.01] * 9, "M": [0.01] * 11}
        self.assertEqual(reso5.cells(by).count("("), 1)


if __name__ == "__main__":
    given = dict(a.split("=", 1) for a in sys.argv[1:])
    if given:
        texts = {}
        for n, d in given.items():
            texts[int(n)] = "\n".join(open(os.path.join(d, f), encoding="utf-8").read() for f in sorted(os.listdir(d)) if f.endswith(".txt"))  # fmt: skip
        got = attack(texts)
        print(f"{sum(len(rows(t)) for t in texts.values())} rows; worked out: {len(got)}")  # fmt: skip
        sys.exit(1 if got else 0)
    unittest.main()
