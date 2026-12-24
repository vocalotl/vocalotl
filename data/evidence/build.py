#!/usr/bin/env python3
"""data/app/evidence.json: every test figure the app shows, read from the results files (docs/architecture.md).

    python3 -I data/evidence/build.py            writes it
    python3 -I data/evidence/build.py --check    fails if the committed file differs

No count under 10 is written, and none can be worked out from what is: every number of people goes through `Counts`,
which knows what the file gives away. A number that is not a count is written as text."""

import itertools
import json
import os
import re
import sys
from decimal import ROUND_HALF_UP, Decimal

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join("data", "app", "evidence.json")

T1 = "bench/m3/results/locked/test1_locked_fold.txt"
T2 = "bench/m3/results/locked/test2_ears.txt"
T3 = "bench/m3/results/locked/test3_saa.txt"
T4 = "bench/m3/results/locked/test4_perception.txt"
SDC = "docs/research/pitch-sdc-locked-results.md"
RATES_DOC = "docs/design/progress-drive-vq-review-1.md"
OOF = "docs/research/map-heard-oof.md"
PRAAT = "data/validation/results/pitch_vs_praat.v3.json"
RESO = "bench/RESULTS_v3.md"
VQ = "docs/research/vq-multiday-results.md"
LIVE_PITCH = "docs/research/live-pitch-round4-results.md"
LIVE_BREATH = "docs/research/live-breath5-results.md"


class Leak(Exception):
    pass


class Shown(int):
    """A count that `Counts` has let through."""


class Counts:
    """Groups of people (or voices), what is published of each, and what can be worked out from that."""

    def __init__(self):
        self.known = {}  # group: the numbers it may be, to a reader of the file
        self.splits = []  # (whole, parts that do not overlap)
        self.shares = []  # (group, lowest share, highest share)

    def show(self, group, exact, tens=False):
        """`exact` people, written as they are or rounded down to tens."""
        value = exact // 10 * 10 if tens else exact
        if value < 10:
            raise Leak(f"{group}: a count under 10")
        fits = set(range(value, value + 10)) if tens else {value}
        self.known[group] = self.known.get(group, fits) & fits
        return Shown(value)

    def split(self, whole, *parts):
        self.splits.append((whole, parts))

    def share(self, group, low, high):
        """A share of `group` between `low` and `high` is published."""
        self.shares.append((group, Decimal(low), Decimal(high)))

    def check(self):
        """A rest or a share that can only be 1 to 9 people is given away."""
        for whole, parts in self.splits:
            if whole not in self.known:
                continue
            shown = [p for p in parts if p in self.known]
            for n in range(1, len(shown) + 1):
                for some in itertools.combinations(shown, n):
                    low = min(self.known[whole]) - sum(max(self.known[p]) for p in some)
                    high = max(self.known[whole]) - sum(min(self.known[p]) for p in some)
                    if max(low, 0) >= 1 and high <= 9:
                        raise Leak(f"{whole} without {', '.join(some)} leaves {max(low, 0)} to {high}")
        for group, low, high in self.shares:
            these, rest = set(), set()
            for n in self.known[group]:
                for k in range(int(low * n), min(n, int(high * n) + 1) + 1):
                    if low * n <= k <= high * n:
                        these.add(k)
                        rest.add(n - k)
            for what, fits in ((group, these), (f"the rest of {group}", rest)):
                if fits and min(fits) >= 1 and max(fits) <= 9:
                    raise Leak(f"a share gives away {what}: {min(fits)} to {max(fits)}")


def fixed(x, places):
    """`x` with `places` decimals, halves up, with a true minus sign."""
    d = Decimal(str(x)).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)
    return str(d).replace("-", "−")


def read(path, repo=REPO):
    with open(os.path.join(repo, path), encoding="utf-8") as f:
        return f.read()


def find(pattern, text, what):
    m = re.search(pattern, text, re.M)
    if not m:
        raise SystemExit(f"not found: {what}")
    return m


def need(ok, what):
    if not ok:
        raise SystemExit(f"no longer true: {what}")


def pct_share(counts, group, percent, places=0):
    """The share of `group` as a percentage with `places` decimals, and what it lets a reader work out."""
    text = fixed(percent, places)
    half = Decimal(5).scaleb(-places - 1)
    counts.share(group, (Decimal(text) - half) / 100, (Decimal(text) + half) / 100)
    return text


def section(text, start, end):
    a = text.index(start)
    b = text.index(end, a + len(start))
    return text[a:b]


def bins(report, start):
    """The ten score steps of a reliability table: (n, share labelled female) by step."""
    rows = {}
    for line in report[report.index(start) :].split("\n")[2:]:
        m = re.match(r"\s+(\d)\s+(\d+)\s+[\d.]+\s+([\d.]+)\s*$", line)
        if not m:
            break
        step, n, female = int(m[1]), int(m[2]), float(m[3])
        rows[step] = (n, round(n * female))
    need(rows, f"a table under {start}")
    return rows


def matched(rows):
    """Voices whose side (score under or over 0.5) is their label."""
    return sum(f if step >= 5 else n - f for step, (n, f) in rows.items()), sum(n for n, _ in rows.values())


def heard(c):
    t1, t2, t3, t4 = read(T1), read(T2), read(T3), read(T4)

    def core(report, name):
        line = find(rf"^\s+{name}\s+n=(\d+).*$", report, name)
        values = dict(re.findall(r"\b(\w+)=([\d.]+)", line[0]))
        return int(values["n"]), values

    core1 = section(t1, "\nCore model\n", "\nCore + voice quality")
    groups = []
    for key in ("all", "commonvoice", "librispeech"):
        n, v = core(core1, key)
        row = {
            "id": key,
            "n": c.show(f"test1 {key}", n, tens=True),
            "auc": fixed(v["auc"], 3),
            "ece": fixed(v["ece"], 3),
        }
        if key == "all":
            total = n
            row["less_certain_pct"] = pct_share(c, "test1 all", 100 * float(v["less_certain"]), 1)
        groups.append(row)
    c.split("test1 all", "test1 commonvoice", "test1 librispeech")

    # the three middle steps of the app's bands are one here (too few voices each)
    steps = bins(t1, "Reliability (all speakers, 10 bins of P(F))")
    cuts = (("0.10", "0.90"), (0, 1, 9))
    bands = []
    for name, part in zip(("low", "middle", "high"), ((0,), tuple(range(1, 9)), (9,))):
        n = sum(steps.get(s, (0, 0))[0] for s in part)
        female = sum(steps.get(s, (0, 0))[1] for s in part)
        key = f"test1 band {name}"
        row = {"n": c.show(key, n, tens=True)}
        if female / n < 0.05:
            c.share(key, "0", "0.05")
            row["female_under_pct"] = "5"
        else:
            row["female_pct"] = pct_share(c, key, 100 * female / n)
        bands.append(row)
    c.split("test1 all", "test1 band low", "test1 band middle", "test1 band high")
    right, voices = matched(steps)
    need(voices == total, "the score steps of test 1 hold every voice")
    test_voices = c.show("test1 all", total)
    match = pct_share(c, "test1 all", 100 * right / voices)

    listeners = []
    for key, label in (("all", "all annotated"), ("F", "label F"), ("M", "label M")):
        m = find(rf"^\s+{label}\s+(\d+)\s+([\d.]+)\s+\[(-?[\d.]+), (-?[\d.]+)\]", core1 + t1, label)
        listeners.append(
            {"id": key, "n": c.show(f"rated {key}", int(m[1])), "rho": fixed(m[2], 2), "low": fixed(m[3], 2), "high": fixed(m[4], 2)}
        )
    c.split("rated all", "rated F", "rated M")

    # EARS: its exact share would give away a group under 10, so only "more than 9 in 10"
    n, v = core(section(t2, "core", "reliability (core)"), "core")
    right, voices = matched(bins(t2, "reliability (core):"))
    need(voices == n and right > 0.9 * n, "more than 9 in 10 EARS voices match their label")
    limit = find(r"EARS ECE bar ([\d.]+) .*reweighted ECE ([\d.]+) -> below", t2, "the EARS limit")
    ears = {
        "n": c.show("ears", n, tens=True),
        "auc": fixed(v["auc"], 3),
        "ece": fixed(v["ece"], 3),
        "ece_balanced": fixed(limit[2], 3),
        "ece_limit": fixed(limit[1], 2),
        "match_over_in_10": "9",
    }
    c.share("ears", "0.9000001", "1")

    saa = {"groups": [], "pitch": []}
    for key, title in (("english_l1", "English-L1 speakers"), ("other_l1", "Non-English-L1 speakers"), ("all", "All frozen-list speakers")):
        m = find(rf"^{title} \(n=(\d+)", t3, title)
        v = core(t3[m.start() :], "core")[1]
        row = {"id": key, "n": c.show(f"saa {key}", int(m[1]), tens=True), "auc": fixed(v["auc"], 3), "ece": fixed(v["ece"], 3)}
        saa["groups"].append(row)
    c.split("saa all", "saa english_l1", "saa other_l1")
    whole = t3[t3.index("All frozen-list speakers") :]
    f0 = whole[whole.index("F0 band (median, Hz)") :]
    for key, label in (("below145", "<145 Hz"), ("145to165", "145-165 Hz"), ("from165", ">=165 Hz")):
        line = find(rf"^\s+{re.escape(label)}\s+(\d+)\s+(\d+)\s+(\d+)\s+(.*)$", f0, label)
        values = re.findall(r"([\d.]+) \[", line[4])  # AUC, log loss, Brier, ECE
        group = f"saa {key}"
        saa["pitch"].append(
            {
                "id": key,
                "n": c.show(group, int(line[1]), tens=True),
                "female": c.show(f"{group} F", int(line[2]), tens=True),
                "auc": values[0],
                "ece": values[3],
            }
        )
        c.split(group, f"{group} F")
    c.split("saa all", "saa below145", "saa 145to165", "saa from165")

    # test 4 is shown in words (which way the score moved); what the words claim is checked here
    reruns = int(find(r"^\s+all\s+n=(\d+)", t4, "test 4 voices")[1])
    both = find(r"^\s+all\s+n=\d+[\s\S]*?hc_both\s+flips (\d+)/", t4, "both shifted")
    need(int(both[1]) > reruns / 2, "most voices changed side with both shifted")
    need("share of voices with P(F) rising 116 -> 207: 1.00" in t4, "the score rose with pitch")
    steps_up = re.findall(r"rising at both steps (\d\.\d\d)", t4)
    need(steps_up and all(float(x) > 0.5 for x in steps_up), "most rose in the blends")

    one = find(r"^\| all \| out-of-fold \|.*\| ([\d.]+)% \((\d+)/(\d+)\) \|$", read(OOF), "one short reading")
    c.show("heard out of fold", int(one[3]))
    c.share("heard out of fold", "0.15", "0.25")

    return {
        "test_voices": test_voices,
        "match_pct": match,
        "bands": {"cuts": list(cuts[0]), "rows": bands},
        "groups": groups,
        "listeners": listeners,
        "ears": ears,
        "saa": saa,
        "reruns": {"voices": c.show("reruns", reruns)},
        "one_reading_near_middle_in_10": fixed(float(one[1]) / 10, 0),
    }


def changes(c):
    """Repeat recordings: what a change has to be, and how often a real one shows."""
    sdc = read(SDC)
    pairs = int(find(r"speakers with a pair \(at least 2\): (\d+)", sdc, "repeat speakers")[1])
    c.show("repeat speakers", pairs, tens=True)  # the report rounds them already
    # each pair is shifted both ways: twice as many cases as pairs
    c.known["shifted pairs"] = {2 * n for n in c.known["repeat speakers"]}

    def rate(size):
        m = find(rf"^- A sustained {size} change in one session of each pair alerts (\d+)% of pairs", sdc, size)
        return pct_share(c, "shifted pairs", m[1])

    # no results file gives the false alarm rate itself, only "under 5%": the words are the design review's
    need(len(re.findall(r"^Two-session rule, frozen .* = \*\*under 5%\*\*", sdc, re.M)) == 2, "false alarms under 5%")
    alarm = find(r"a false \"clear change\" appears about 1 in (\d+) times", read(RATES_DOC), "the false alarm rate")
    device = find(r"\| different native sample rate \(device proxy\) \| ([\d.]+) \[[^\]]*\] st \(n (\d+)\)", sdc, "device")
    return {
        "people": c.show("repeat speakers", pairs, tens=True),
        "false_alarm_one_in": alarm[1],
        "other_device_st": fixed(device[1], 0),
        "other_device_people": c.show("device speakers", int(device[2]), tens=True),
        "pitch_shown": [{"st": s, "pct": rate(f"{s}.0 st")} for s in ("2", "3")],
        "resonance_shown": [{"pct_change": s, "pct": rate(f"{s}%")} for s in ("3", "5")],
    }


def pitch(c):
    praat = json.loads(read(PRAAT))["current_method"]["both"]["all"]
    need(praat["within_1_st"] >= 0.95, "19 of 20 voices within 1 semitone of Praat")
    c.show("praat", praat["n"])
    c.share("praat", "0.95", "1")
    low, high = praat["mid95"]
    return {"praat": {"voices": c.show("praat", praat["n"]), "low_st": fixed(low, 1), "high_st": fixed(high, 1), "within_1_st_in_20": "19"}}


def resonance(c):
    text = read(RESO)
    voices = int(find(r"^## Synthetic v3 \((\d+) speakers", text, "synthetic voices")[1])

    def error(arm):
        return fixed(100 * float(find(rf"^\| {arm} \| fuse \| [\d.]+ \| ([\d.]+) \|", text, arm)[1]), 1)

    return {"computer_voices": c.show("computer voices", voices), "clear_error_pct": error("clean"), "phone_error_pct": error("stress")}


def weight(c):
    text = read(VQ)
    scored = find(r"^\| rule 1: all-speaker cell scorable [^|]*\| yes, (\d+) \| yes, (\d+) \|", text, "people scored")
    return {"weight_people": c.show("weight people", int(scored[1])), "breath_people": c.show("breath people", int(scored[2]))}


def live(c):
    p, b = read(LIVE_PITCH), read(LIVE_BREATH)
    speakers = int(find(r"^(\d+) fresh LibriSpeech speakers", p, "live pitch speakers")[1])
    close = find(r"^\| \*\*A3\*\* within 50 cents, clean \| [\d.]+ % \| ([\d.]+) % \|", p, "A3")
    quiet = find(r"^\| Missed voice, clean \(reported\) \| [\d.]+ % \| ([\d.]+) % \|", p, "missed, quiet")
    loud = find(r"^\| Missed voice, 30 / 20 / 10 dB \| [^|]*\| [\d.]+ / [\d.]+ / ([\d.]+) % \|", p, "missed, loud")
    fresh = int(find(r"(\d+) fresh speakers \(\d+ F, \d+ M", b, "live breathiness speakers")[1])
    steady = find(r"^\| The same in steady noise, % \|.*\| ([\d.]+); [\d.; ]+ \|$", b, "steady noise")
    goes = find(r"^\| the same: readings over 1\.3 dB off, % \|.*\| ([\d.]+); ([\d.]+) \|$", b, "noise that goes")
    talker = find(r"(\d+) % of the readings are more than 1\.3 dB off with all three", b, "a talker")

    def rest(off):
        return fixed(100 - Decimal(off), 0)

    return {
        "pitch_people": c.show("live pitch speakers", speakers),
        "pitch_close_pct": fixed(close[1], 0),
        "line_quiet_pct": rest(quiet[1]),
        "line_loud_pct": rest(loud[1]),
        "breath_people": c.show("live breath speakers", fresh),
        "breath_steady_pct": rest(steady[1]),
        "breath_talker_pct": rest(talker[1]),
        "breath_coming_going_pct": rest(max(goes[1], goes[2], key=Decimal)),
    }


def plain(x, path="evidence"):
    """The tree as JSON: every number in it has to be a count that `Counts` let through."""
    if isinstance(x, dict):
        return {k: plain(v, f"{path}.{k}") for k, v in x.items()}
    if isinstance(x, list):
        return [plain(v, f"{path}[{i}]") for i, v in enumerate(x)]
    if isinstance(x, Shown):
        return int(x)
    if isinstance(x, str):
        return x
    raise Leak(f"{path}: a bare number; counts go through Counts, other figures are text")


def build():
    c = Counts()
    tree = {
        "about": "Generated by data/evidence/build.py from the results files. Do not edit.",
        "heard": heard(c),
        "changes": changes(c),
        "pitch": pitch(c),
        "resonance": resonance(c),
        "weight": weight(c),
        "live": live(c),
    }
    c.check()
    return json.dumps(plain(tree), indent=2, ensure_ascii=False) + "\n"


def main(argv):
    text = build()
    path = os.path.join(REPO, OUT)
    if "--check" in argv:
        if not os.path.exists(path) or read(OUT) != text:
            raise SystemExit(f"{OUT} is out of date: run python3 -I data/evidence/build.py")
        return
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


if __name__ == "__main__":
    main(sys.argv[1:])
