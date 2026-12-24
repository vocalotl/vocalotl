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
OOF = "docs/research/map-heard-oof.md"
PRAAT = "data/validation/results/pitch_vs_praat.v3.json"
RESO = "bench/RESULTS_v3.md"
VQ = "docs/research/vq-multiday-results.md"
LIVE_PITCH = "docs/research/live-pitch-round4-results.md"
LIVE_BREATH = "docs/research/live-breath5-results.md"
COMPARED = "docs/research/voice-quality-comparison-results.md"
PLAN = "docs/plan.md"
# No Actions run scored test 1 (the scorer was run off CI), so its day is that of the first commit of its results file:
# gh api repos/vocalotl/vocalotl/commits/826504d7 --jq .commit.committer.date
T1_FIRST = ("826504d7233e0ce6213b4b5aea7adf8099da06fc", "2026-12-16T18:12:30Z")
DESIGN = os.path.join("docs", "design")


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
    if not Decimal(str(x)).is_finite():
        raise Leak(f"not a number: {x}")
    d = Decimal(str(x)).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)
    return str(d).replace("-", "−")


def read(path, repo=REPO):
    if os.path.normpath(path).startswith(DESIGN + os.sep):
        raise Leak(f"{path}: a design document is not a source")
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


def row(pattern, text, header, what):
    """The table row `pattern` finds, in a table whose columns are still those of `header`."""
    m = find(pattern, text, what)
    above = text[: m.start()].split("\n")
    i = len(above) - 1
    while i and above[i - 1].startswith("|"):
        i -= 1
    need(above[i] == header, f"the columns of the table with {what}")
    return m


def columns(line, header, what):
    """The same for a table set in spaces."""
    need(line.split() == header.split(), f"the columns of the table with {what}")


def load(path):
    def refuse(constant):
        raise Leak(f"{path}: {constant}")

    return json.loads(read(path), parse_constant=refuse)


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
    lines = report[report.index(start) :].split("\n")
    columns(lines[1], "bin n mean_p observed", start)
    for line in lines[2:]:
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
    total = core(core1, "all")[0]
    steps = bins(t1, "Reliability (all speakers, 10 bins of P(F))")
    right, voices = matched(steps)
    need(voices == total, "the score steps of test 1 hold every voice")
    test_voices = c.show("test1 all", total)
    match = pct_share(c, "test1 all", 100 * right / voices)

    graded = (core1 + t1)[: find(r"^\s+all annotated", core1 + t1, "rated voices").start()]
    columns(graded.rstrip().split("\n")[-1], "group n rho 95% CI distinct sums", "rated voices")
    rated = find(r"^\s+all annotated\s+(\d+)\s", core1 + t1, "rated voices")
    listeners = {"voices": c.show("rated all", int(rated[1]))}
    c.split("test1 all", "rated all")
    # the page puts a word to each figure: Good, Moderate, Nearly none
    for key, label, low, high in (("all", "all annotated", 0.75, 0.9), ("male", "label M", 0.4, 0.6), ("female", "label F", 0, 0.2)):
        rho = find(rf"^\s+{label}\s+\d+\s+([\d.]+)\s+\[", core1 + t1, label)[1]
        need(low <= float(rho) < high, f"the word for agreement, {label}")
        listeners[key] = fixed(rho, 2)

    # EARS: its exact share would give away a group under 10, so only "more than 9 in 10"
    n = core(section(t2, "core", "reliability (core)"), "core")[0]
    right, voices = matched(bins(t2, "reliability (core):"))
    need(voices == n and right > 0.9 * n, "more than 9 in 10 EARS voices match their label")
    c.show("ears", n, tens=True)
    c.share("ears", "0.9000001", "1")

    saa = int(find(r"^All frozen-list speakers \(n=(\d+)", t3, "all of the accent archive")[1])
    whole = t3[t3.index("All frozen-list speakers") :]
    f0 = whole[whole.index("F0 band (median, Hz)") :]
    columns(f0.split("\n")[1], "group n nF nM AUC [95% CI] logloss_cb [95% CI] Brier [95% CI] ECE [95% CI]", "pitch bands")
    bands = []
    for low, high, label in ((None, "145", "<145 Hz"), ("145", "165", "145-165 Hz"), ("165", None, ">=165 Hz")):
        line = find(rf"^\s+{re.escape(label)}\s+\d+\s+\d+\s+\d+\s+(.*)$", f0, label)
        ece = re.findall(r"([\d.]+) \[", line[1])[3]  # AUC, log loss, Brier, ECE
        bands.append({"from_hz": low, "to_hz": high, "gap_points": fixed(100 * Decimal(ece), 1)})
    need(max(bands, key=lambda b: Decimal(b["gap_points"])) is bands[1], "the middle pitch band is the weakest")

    set_to = find(r"median F0 set to ([\d, ]+) Hz", t4, "test 4 pitches")[1].split(", ")
    header = "| voices | model | label's end band | label's side | other side | range reaches a middle band |"
    one = row(r"^\| all \| out-of-fold \|.*\| [\d.]+% \((\d+)/(\d+)\) \|$", read(OOF), header, "one short reading")
    near, readings = int(one[1]), c.show("heard out of fold", int(one[2]))
    c.share("heard out of fold", "0.15", "0.25")

    return {
        "test_voices": test_voices,
        "match_pct": match,
        "listeners": listeners,
        "ears_match_over_in_10": "9",
        "pitch_voices": c.show("saa all", saa, tens=True),
        "pitch_bands": bands,
        "listening_study_hz": set_to[1:4],
        "one_reading_near_middle_in_10": fixed(Decimal(10 * near) / Decimal(int(readings)), 0),
        "one_reading_voices": readings,
    }


def dates(c):
    """When each test was run, as the report or its record says."""

    def named(iso):
        y, m, d = iso.split("-")
        need(m == "12", "the months are named")
        return f"{int(d)} December {y}"

    def day(path, pattern):
        """The date on the line of `path` that says when it was scored."""
        return named(find(pattern, read(path), f"a date in {path}")[1])

    date = r"(\d{4}-\d\d-\d\d)"
    commit, utc = T1_FIRST
    return {
        "main_test": named(utc[:10]),
        "main_test_record": {"commit": commit, "committed_utc": utc},
        "one_reading": day(OOF, rf"^# Heard-as on map voices, out of fold \({date}\)$"),
        "praat": named(load(PRAAT)["date"]),
        # its report gives no date: the plan's line about scoring it does
        "repeat_recordings": day(PLAN, rf"^- \*\*Registered and scored \({date};[^)]*`{re.escape(SDC)}`"),
        "computer_voices": day(RESO, rf"^# M3b test results \(v3\), scored once on {date}$"),
        "repeat_voice_quality": day(VQ, rf"^# Results: multi-day noise bands for weight and breathiness \({date}\)$"),
        "comparing_people": day(PLAN, rf"\*\*Result {date}\*\* \(`docs/research/prereg-voice-quality-comparison\.md`"),
        "live_pitch": day(LIVE_PITCH, rf"^# Results: live pitch round 4, .*\({date}\)$"),
        "live_breathiness": day(LIVE_BREATH, rf"^Confirm run \(scored once\): .*, {date}\. "),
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

    bounds = re.findall(r"^Two-session rule, frozen .* = \*\*under (\d+)%\*\*", sdc, re.M)
    need(len(bounds) == 2 and bounds[0] == bounds[1] and 100 % int(bounds[0]) == 0, "one false alarm bound, 1 in a whole number")
    header = "| group | SDC = 1.96 sd(d) [95% speaker-bootstrap CI] | mean d [CI] |"
    device = row(r"^\| different native sample rate \(device proxy\) \| ([\d.]+) \[[^\]]*\] st \(n (\d+)\)", sdc, header, "device")
    c.split("repeat speakers", "device speakers")
    return {
        "people": c.show("repeat speakers", pairs, tens=True),
        "false_alarm_under_one_in": str(100 // int(bounds[0])),
        "other_device_st": fixed(device[1], 0),
        "other_device_people": c.show("device speakers", int(device[2]), tens=True),
        "pitch_shown": [{"st": s, "pct": rate(f"{s}.0 st")} for s in ("2", "3")],
        "resonance_shown": [{"pct_change": s, "pct": rate(f"{s}%")} for s in ("3", "5")],
    }


def pitch(c):
    praat = load(PRAAT)["current_method"]["both"]["all"]
    need(praat["within_1_st"] >= 0.95, "19 of 20 voices within 1 semitone of Praat")
    voices = c.show("praat", praat["n"])
    c.share("praat", "0.95", "1")
    low, high = praat["mid95"]
    return {"praat": {"voices": voices, "low_st": fixed(low, 1), "high_st": fixed(high, 1), "within_st": "1", "within_in_20": "19"}}


def resonance(c):
    text = read(RESO)
    voices = int(find(r"^## Synthetic v3 \((\d+) speakers", text, "synthetic voices")[1])

    def error(arm):
        header = "| arm | method | slope | RMSE | F0 slope | prediction | met |"
        return fixed(100 * float(row(rf"^\| {arm} \| fuse \| [\d.]+ \| ([\d.]+) \|", text, header, arm)[1]), 1)

    return {"computer_voices": c.show("computer voices", voices), "clear_error_pct": error("clean"), "phone_error_pct": error("stress")}


def weight(c):
    header = r"| | weight (H1\*-H2\*) | breathiness (CPPS) |"
    scored = row(r"^\| rule 1: all-speaker cell scorable [^|]*\| yes, (\d+) \| yes, (\d+) \|", read(VQ), header, "people scored")
    # comparing people: how many had two usable sessions, at the measure with the fewest
    confirm = read(COMPARED)
    confirm = confirm[confirm.index("## Confirm phase") :]
    usable = r"^\| speakers with 2\+ usable sessions [^|]*\| (\d+) / [^|]*\| (\d+) / "
    cells = [row(usable, part, "| | F | M |", "people compared") for part in confirm.split("\n#### ")[1:] if "usable sessions" in part]
    need(len(cells) == 4, "four measures compared")
    return {
        "weight_people": c.show("weight people", int(scored[1])),
        "breath_people": c.show("breath people", int(scored[2])),
        "compared_people": c.show("compared people", min(int(m[1]) + int(m[2]) for m in cells), tens=True),
    }


def live(c):
    p, b = read(LIVE_PITCH), read(LIVE_BREATH)
    speakers = int(find(r"^(\d+) fresh LibriSpeech speakers", p, "live pitch speakers")[1])
    checks, rules = "| Check | Shipped | **P10 (frozen)** | Limit | |", "| | V60 | N2 | R |"
    close = row(r"^\| \*\*A3\*\* within 50 cents, clean \| [\d.]+ % \| ([\d.]+) % \|", p, checks, "A3")
    quiet = row(r"^\| Missed voice, clean \(reported\) \| [\d.]+ % \| ([\d.]+) % \|", p, checks, "missed, quiet")
    loud = row(r"^\| Missed voice, 30 / 20 / 10 dB \| [^|]*\| [\d.]+ / [\d.]+ / ([\d.]+) % \|", p, checks, "missed, loud")
    fresh = int(find(r"(\d+) fresh speakers \(\d+ F, \d+ M", b, "live breathiness speakers")[1])
    steady = row(r"^\| The same in steady noise, % \|.*\| ([\d.; ]+) \|$", b, rules, "steady noise")
    goes = row(r"^\| the same: readings over 1\.3 dB off, % \|.*\| ([\d.]+); ([\d.]+) \|$", b, rules, "noise that goes")
    talker = find(r"(\d+) % of the readings are more than 1\.3 dB off with all three", b, "a talker")

    need(close[0].count("within 50 cents") == 1, "close is within half a semitone")
    off = find(r"readings over ([\d.]+) dB off, %", b, "how far off counts")[1]

    def rest(off):
        return fixed(100 - Decimal(off), 0)

    return {
        "pitch_people": c.show("live pitch speakers", speakers),
        "pitch_close_pct": fixed(close[1], 0),
        "close_within": "half a semitone",
        "line_quiet_pct": rest(quiet[1]),
        "line_loud_pct": rest(loud[1]),
        "breath_people": c.show("live breath speakers", fresh),
        "breath_off_db": off,
        "breath_steady_pct": rest(max(steady[1].split("; "), key=Decimal)),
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
    if x is None or isinstance(x, str):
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
        "dates": dates(c),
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
