"""The band check (docs/research/prereg-band-check.md, Amendment 2). Chosen on the explore speakers (run 51511415448), then frozen.

decide(features) -> {"high": bool, "low": bool, "end": "under 5" | "over 5" | "gradual" | None}
- high: high sounds are cut. Both the s-like sounds (against the vowels' body, room noise taken off) and the middle of all speech
  frames (against 2.5 to 3.5 kHz) have to be weak at 6 to 8 kHz: a microphone changes every sound, a voice only one kind.
- low: low sounds are cut. The speech frames are weak at 100 to 250 Hz against 300 to 500 Hz.
- end, with high: a sudden end under or over 5 kHz, or a gradual one. It only picks the words and what Heard as leaves out."""

import math

from features import EDGES

HISS, MIDDLE, LOW = -41.0, -31.0, -8.0  # dB
STEP = 20.0  # dB from one band to the next: a sudden end
ROOM = 3  # times the power of the quietest frames is taken off


def power(levels, lo, hi):
    v = [10 ** (x / 10) for x, a in zip(levels, EDGES) if lo <= a < hi]
    return sum(v) / len(v)


def ratio(a, b):
    return 10 * math.log10(max(a, 1e-12) / max(b, 1e-12))


def decide(f):
    top = lambda name: power(f[name], 6000, 8000)
    hiss = max(top("hiss") - ROOM * top("quiet"), top("hiss") * 1e-3)
    p50, p75 = f["p"]["50"], f["p"]["75"]
    high = (
        ratio(hiss, power(f["loud"], 300, 1000)) < HISS
        and ratio(power(p50, 6000, 8000), power(p50, 2500, 3500)) < MIDDLE
    )
    # the first band from 3 kHz after which the level falls by STEP; its upper edge
    ends = [
        a + 500 for a, x, y in zip(EDGES, p75, p75[1:]) if a >= 3000 and x - y >= STEP
    ]
    sudden = ("over 5" if ends[0] > 5000 else "under 5") if ends else "gradual"
    return {
        "high": high,
        "low": ratio(power(p75, 100, 250), power(p75, 300, 500)) < LOW,
        "end": sudden if high else None,
    }
