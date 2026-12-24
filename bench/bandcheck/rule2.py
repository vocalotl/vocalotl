"""The narrower band check (docs/research/prereg-band-check-2.md), frozen with that plan. The numbers were picked after the test of
rule.py, on some of its speakers.

decide(features) -> {"high": bool, "low": bool, "end": "under 5" | "over 5" | None}: rule.py, but a gradual end says nothing, and low
sounds have to be 12 dB down instead of 8."""

import rule

LOW = -12.0  # dB: 100 to 250 Hz against 300 to 500 Hz


def decide(f):
    r = rule.decide(f)
    high = r["end"] in ("under 5", "over 5")
    p75 = f["p"]["75"]
    low = rule.ratio(rule.power(p75, 100, 250), rule.power(p75, 300, 500)) < LOW
    return {"high": high, "low": low, "end": r["end"] if high else None}
