"""The measurements of data/measures.json, read from a row of the cue tables (docs/architecture.md).

The values are in the model's units and are the ones bench/m3/features.py (frozen) reads; data/test_measures.py
checks that they agree for every map voice. NaN means the value is left out."""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "measures.json"), encoding="utf-8") as f:
    DEFINITIONS = json.load(f)
MEASURES = DEFINITIONS["measures"]
# The measurements that come from the cue tables, in the model's order.
CUES = tuple(k for k, m in MEASURES.items() if "table" in m)


def cue_blanks(path=os.path.join(HERE, "validation", "exclusions.json")):
    """{"corpus/speaker": names of table fields that must not be used}."""
    with open(path, encoding="utf-8") as f:
        return {k: frozenset(v["cues"]) for k, v in json.load(f).get("cue_blanks", {}).items()}


def _number(x):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return float("nan")
    return v if math.isfinite(v) else float("nan")


def values(cues, blanked=frozenset()):
    """The measurements of one table row: `cues` is its "cues" block, `blanked` its entry of `cue_blanks`."""
    voiced_s = _number(cues.get("f0g_uncensored_frames")) * DEFINITIONS["f0_frame_s"]
    out = {}
    for name in CUES:
        m = MEASURES[name]
        least = m.get("least", {}).get("voiced_s")
        v = _number(cues.get(m["table"]))
        # half a frame of slack: the frame count times the frame length is not exact
        if least is not None and not voiced_s >= least - DEFINITIONS["f0_frame_s"] / 2:
            v = float("nan")
        if blanked & set(m.get("blank", {}).get("cue_blanks", ())):
            v = float("nan")
        if m["model"] == "ln":
            v = math.log(v) if v > 0 else float("nan")
        out[name] = v
    return out
