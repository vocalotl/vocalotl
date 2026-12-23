"""Whether trace files have what the judge needs: python3 -I bench/livebreath5/schema5.py [--any] TRACE.jsonl [...]
Looks at names, types and lengths only: every speaker once, every stream, every field, numbers finite, lists as long as each other, the three
minute streams whole. It compares no reading with a clean one, no state with a level, and computes nothing of the study, so confirm may run it
before its marker. Also that `mismatch` is 0 everywhere: the program that wrote the lines counted there the updates whose voice over noise is
not the app's own. That is a check of the program, printed as pass or fail only.
--any: any number of speakers and any places (else confirm's: 231 to 240, the ARTE places). Prints the first fault without its speaker."""

import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arte  # noqa: E402

KINDS = ["room", "babble", "hum", "tone"]
STEADY = [f"{k} {s}" for k in KINDS for s in (30, 25, 20, 15)]
CHANGES = [f"change {k}" for k in KINDS]
OTHERS = ["change rarely", "change breaths", "rarely 30", "talker spells", "talker steady", "spells room", "spells babble"]  # fmt: skip
OTHERS += [f"breath {k} {d}" for k in ("pauses", "edges", "no edges", "echo") for d in (15, 20)]  # fmt: skip
WITH_DOTS = ["clean", "long", *STEADY, *CHANGES]
CONDS = [*WITH_DOTS, *OTHERS]
PLACES = {n for n in arte.PLACES if n != "ARTE_DIFFUSE"}
FIELDS = {"name", "rec", "truth", "mismatch", "speech", "value", "local", "lv"}
UPDATE_FRAMES = 10  # levels an update
WHOLE = [
    "long",
    *CHANGES,
    *(c for c in OTHERS if not c.startswith("breath")),
]  # three minutes
WHOLE_UPDATES = 900


def number(x):
    return type(x) in (int, float) and abs(x) < 1e9  # NaN and infinity are not


def fault(c, any_place):
    """What is wrong with one stream, or None."""
    want = FIELDS | ({"dots"} if c.get("name") in WITH_DOTS else set())
    if set(c) != want:
        return "fields missing or unknown: " + " ".join(sorted(want ^ set(c)))
    synthetic = c["name"].split()[-1] in ("hum", "tone") or c["name"].split()[0] in ("clean", "long", "hum", "tone")  # fmt: skip
    if type(c["rec"]) is not str or bool(c["rec"]) == synthetic:
        return "rec"
    if not (any_place or synthetic or c["rec"] in PLACES):
        return "an unknown place"
    if not (c["truth"] is None or number(c["truth"])):
        return "truth"
    if type(c["mismatch"]) is not int:
        return "mismatch"
    n = len(c["speech"])
    if type(c["speech"]) is not str or n < 100 or set(c["speech"]) - {"0", "1"}:
        return "speech"
    if c["name"] in WHOLE and n != WHOLE_UPDATES:
        return "not three minutes long"
    for k in ("value", "local"):
        if len(c[k]) != n or not all(x is None or number(x) for x in c[k]):
            return k
    # the levels after the last update: up to one update's
    if not 0 <= len(c["lv"]) - UPDATE_FRAMES * n <= UPDATE_FRAMES or not all(
        map(number, c["lv"])
    ):  # fmt: skip
        return "lv"
    for d in c.get("dots", []):
        if len(d) != 4 or not all(map(number, d)) or not 0 <= d[0] < d[1] <= d[2]:
            return "dots"
    return None


def read(paths, any_number=False):
    """(the first fault of form or None, whether every figure is the app's)"""
    ids, sexes, same = set(), set(), True
    for p in paths:
        with open(p, encoding="utf-8") as f:
            for l in f:
                try:
                    u = json.loads(l)
                    if set(u) != {"id", "sex", "conds"} or u["sex"] not in ("F", "M"):
                        return "a speaker's fields", False
                    if sorted(c["name"] for c in u["conds"]) != sorted(CONDS):
                        return "streams missing or unknown", False
                    for c in u["conds"]:
                        if bad := fault(c, any_number):
                            return f"{c['name']}: {bad}", False
                        same &= c["mismatch"] == 0
                except (ValueError, KeyError, TypeError, AttributeError):
                    return "a line that cannot be read", False
                if u["id"] in ids:
                    return "a speaker twice", False
                ids.add(u["id"])
                sexes.add(u["sex"])
    if not any_number and not 230 < len(ids) <= 240:
        return "not 240 speakers, or 9 fewer at most", False
    return None if sexes == {"F", "M"} else "speakers of one sex only", same


if __name__ == "__main__":
    a = sys.argv[1:]
    bad, same = read([x for x in a if x != "--any"], "--any" in a)
    print("form: " + (f"fail ({bad})" if bad else "pass"))
    if not bad:
        print("the app's own figures: " + ("pass" if same else "fail"))
    sys.exit(0 if same and not bad else 1)
