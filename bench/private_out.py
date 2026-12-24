"""What a study may publish when private speakers are in its figures (Common Voice: no group of under 10 people, direct or worked out).

Anyone can recount the public takes of a study. A pooled share then gives away the private part: pooled minus public. So a scorer
hands over both parts, and this module writes the share:

    share((hits, n) of the public takes, (hits, n) of the private ones) -> "84 %" or, when 0 to 9 private people could be meant, a range

The range is what the whole would be with 0 and with 9 private people there, so it says no more than "under 10".

    python3 -I bench/private_out.py FILE_OR_FOLDER...     # before every upload: stops when a file holds what a scorer must not hand out

It stops at a file of rows, at a number with more than 3 decimals (an unrounded median is one person's value) and at a named count of 1 to 9 in a JSON.
The job log is as public as the file. So a scorer never prints its table: this check prints the file's hash instead."""

import hashlib, json, os, re, sys

SMALL = 10
COUNTS = {
    "n",
    "k",
    "count",
    "speakers",
    "people",
    "takes",
    "lost",
    "outside",
    "cross",
    "hits",
}


def text(lo, hi):
    a, b = f"{100 * lo:.0f}", f"{100 * hi:.0f}"
    return f"{a} %" if a == b else f"{a} to {b} %"


def share(public, private):
    """Share of the hits in both parts together."""
    (k, n), (kp, m) = public, private
    assert 0 <= k <= n and 0 <= kp <= m, "hits within the takes"
    whole = n + m
    if not whole:
        return "–"
    if not m:
        return text(k / whole, k / whole)
    if m < 2 * SMALL:  # hits or the rest would always be small: nothing is said of them
        return text(k / whole, (k + m) / whole)
    if kp < SMALL:
        return text(k / whole, (k + SMALL - 1) / whole)
    if m - kp < SMALL:
        return text((k + m - SMALL + 1) / whole, (k + m) / whole)
    return text((k + kp) / whole, (k + kp) / whole)


def tens(public, private):
    """A number of people, rounded down to tens; a small private part is not to be had from it."""
    if 0 < private < SMALL:
        return f"{public} to {public + SMALL - 1}"
    n = public + private
    return "under 10" if n < SMALL else str(n // SMALL * SMALL)


def fits(printed, k, whole, m):
    """The numbers of private hits, of m, that would be printed the same way."""
    lo, _, hi = printed.rstrip(" %").partition(" to ")
    lo, hi = float(lo) - 0.5, float(hi or lo) + 0.5
    return {j for j in range(m + 1) if lo - 1e-9 <= 100 * (k + j) / whole <= hi + 1e-9}


def shares(parts):
    """The shares of the parts of one whole, [(public hits, private hits)]: a small one must not follow from the others."""
    n, m = sum(a for a, _ in parts), sum(b for _, b in parts)
    out = [share((a, n), (b, m)) for a, b in parts]
    if not m:
        return out
    allowed = [fits(t, a, n + m, m) for t, (a, _) in zip(out, parts)]
    for i, (_, b) in enumerate(parts):
        rest = [s for j, s in enumerate(allowed) if j != i]
        lo, hi = max(0, m - sum(map(max, rest))), m - sum(map(min, rest))
        if b < SMALL and (lo > 0 or hi < min(m, SMALL - 1)):
            five = lambda k: f"about {5 * round(20 * k / (n + m))} %"
            return [t if q < SMALL else five(a + q) for t, (a, q) in zip(out, parts)]
    return out


def faults(path):
    """Places in a file that must not be published; never the values."""
    if path.endswith((".jsonl", ".csv", ".tsv", ".gz", ".npz", ".npy")):
        return ["rows, not pooled figures"]
    with open(path, encoding="utf-8") as f:
        s = f.read()
    out = []
    if path.endswith(".json"):

        def walk(v, where):
            if isinstance(v, dict):
                for k, x in v.items():
                    if k in COUNTS and type(x) is int and 0 < x < SMALL:
                        out.append(f"{where}/{k}: a count under 10")
                    walk(x, f"{where}/{k}")
            elif isinstance(v, list):
                for i, x in enumerate(v):
                    walk(x, f"{where}/{i}")
            elif isinstance(v, float) and round(v, 3) != v:
                out.append(f"{where}: not rounded")

        walk(json.loads(s), "")
    else:
        for i, line in enumerate(s.splitlines(), 1):
            if re.search(r"(?<![\w.])\d+\.\d{4,}", line):
                out.append(f"line {i}: not rounded")
    return out


def main():
    files = []
    for p in sys.argv[1:]:
        inside = [os.path.join(d, f) for d, _, fs in os.walk(p) for f in fs]
        files += sorted(inside) if os.path.isdir(p) else [p]
    bad = [f"{os.path.basename(p)} {x}" for p in files for x in faults(p)]
    for p in files:
        with open(p, "rb") as f:
            print("written", os.path.basename(p), hashlib.sha256(f.read()).hexdigest())
    print(f"{len(files)} files, {len(bad)} places that must not be published")
    print(
        "\n".join(sorted({re.sub(r"[-+]?\d+\.\d+", "a number", x) for x in bad})[:20])
    )
    sys.exit(bool(bad) or not files)


if __name__ == "__main__":
    main()
