#!/usr/bin/env python3
"""Build the two data files the app reads about the map voices (docs/architecture.md):

  data/app/voices.json      every map voice: label, corpus, clip, the seven measurements (blanked and corrected) and Heard as
  data/app/constants.json   the pitch and resonance presets and one take's error

  build.py            write both
  build.py --check    fail when the committed files are not what this gives

Standard library only. Rows of the locked test fold are skipped before their line is parsed. No speaker key is written."""

import hashlib
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(REPO, "data"))

import measures  # noqa: E402

CORPORA = {"librispeech": "LibriSpeech", "vctk": "VCTK"}  # the map's, in its order
TABLE = "data/cues/%s.speakers.v3.jsonl"
SPLIT = "data/splits/m3_speakers.json"
EXCLUSIONS = "data/validation/exclusions.json"
CLIPS = "data/clips/selection.json"
CORRECTIONS = "data/reference/corrections.json"
HEARD = "data/reference/heard.json"
# what the Heard as results depend on, beside the voices' own values
HEARD_MODEL = ("bench/m3/m3_model.json", "bench/map_dimensions_frozen.json")
# per voice: less certain, the place of all its speech, the 5th and 95th and the 25th and 75th percentile of one take
HEARD_COLUMNS = ("less", "at", "lo", "hi", "q1", "q3")
VOICES = "data/app/voices.json"
CONSTANTS = "data/app/constants.json"
# the measurements that place a voice; a voice without one is not on the map
PLACING = ("f0_med", "ln_s")
DECIMALS = {
    "f0_med": 2,
    "f0_p90": 2,
    "f0_sd": 4,
    "ln_s": 4,
    "f2n": 4,
    "ln_speak": 1,
    "vdisp": 4,
}
PITCH_STEP_HZ = 5
SCALE_STEP = 0.01  # one point of resonance


class Stale(SystemExit):
    pass


def read(path):
    with open(os.path.join(REPO, path), encoding="utf-8") as f:
        return f.read()


def load(path):
    return json.loads(read(path))


def corrections(data=None):
    """{"corpus/speaker": {"reason", "remove": true} or {"reason", "values": {measurement: number or null}}}, model units."""
    data = load(CORRECTIONS) if data is None else data
    if set(data) != {"about", "voices"}:
        raise ValueError("corrections: keys are about and voices")
    for key, c in data["voices"].items():
        kind = set(c) - {"reason"}
        if (
            "reason" not in c
            or not str(c["reason"]).strip()
            or kind not in ({"remove"}, {"values"})
        ):
            raise ValueError("corrections %s: a reason, and remove or values" % key)
        if kind == {"remove"} and c["remove"] is not True:
            raise ValueError("corrections %s: remove is true" % key)
        for name, v in c.get("values", {}).items():
            if name not in measures.CUES or not (
                v is None or (type(v) in (int, float) and math.isfinite(v))
            ):
                raise ValueError("corrections %s: bad value of %s" % (key, name))
    return data["voices"]


def voice_values(row):
    """The measurements of a row in model units, blanks and corrections applied."""
    v = measures.values(row["cues"], row.get("_blanks", frozenset()))
    for name, value in row.get("_corrected", {}).items():
        v[name] = float("nan") if value is None else float(value)
    return v


def map_voices(rows, fixes=None):
    """The rows of the map's voices, in its order: the one rule build.py and bench/mapheard/map_heard.py share. `rows` hold dev
    voices only, each with corpus, speaker, cues and `_blanks`."""
    fixes = corrections() if fixes is None else fixes
    out = []
    for corpus in CORPORA:
        for row in rows:
            fix = fixes.get("%s/%s" % (row["corpus"], row["speaker"]), {})
            if row["corpus"] != corpus or fix.get("remove"):
                continue
            row = {**row, "_corrected": fix.get("values", {})}
            v = voice_values(row)
            if all(math.isfinite(v[n]) for n in PLACING):
                out.append(row)
    return out


def dev_rows():
    """The table rows of the dev voices (folds 0 to 4, none excluded), with their labels, folds and blanks."""
    excluded = set(load(EXCLUSIONS)["speakers"])
    split = {
        "%s/%s" % (s["corpus"], s["speaker"]): s
        for s in load(SPLIT)["speakers"]
        if s["fold"] not in ("test", "excluded")
    }
    blanks = measures.cue_blanks()
    speaker = re.compile(r'"speaker":\s*"([^"]+)"')
    for corpus in CORPORA:
        for line in read(TABLE % corpus).splitlines():
            m = speaker.search(line)
            key = m and "%s/%s" % (corpus, m.group(1))
            if key not in split or key in excluded:
                continue
            row = json.loads(line)
            if row["status"] != "ok":
                continue
            yield {
                **row,
                "_key": key,
                "_label": split[key]["label"],
                "_fold": str(split[key]["fold"]),
                "_blanks": blanks.get(key, frozenset()),
            }


def heard_inputs(voices):
    """A hash of what the voices' Heard as was computed from: which voices, their values and folds, and the model."""
    fields = sorted(
        {measures.MEASURES[n]["table"] for n in measures.CUES}
        | {"f0g_uncensored_frames", "scale_ci95"}
    )
    h = hashlib.sha256()
    for path in HEARD_MODEL:
        h.update(hashlib.sha256(read(path).encode()).digest())
    for r in voices:
        item = [
            r["_key"],
            r["_fold"],
            [r["cues"].get(f) for f in fields],
            sorted(r["_blanks"]),
            r["_corrected"],
        ]
        h.update(json.dumps(item, sort_keys=True).encode() + b"\n")
    return h.hexdigest()


def heard_of(voices):
    """The columns of data/reference/heard.json for these voices; stops when it was computed from anything else."""
    file = load(HEARD)
    if file["inputs"] != heard_inputs(voices) or file["key"] != [
        r["_key"] for r in voices
    ]:
        raise Stale(
            "%s was computed from other voices or values: run bench/mapheard/map_heard.py"
            % HEARD
        )
    return {k: file[k] for k in HEARD_COLUMNS}


def shown(name, v):
    """A value in the units of your own result (data/measures.json "model"), or None."""
    if not math.isfinite(v):
        return None
    model = measures.MEASURES[name]["model"]
    if model == "st":
        v = 100 * 2 ** (v / 12)
    elif model == "ln":
        v = math.exp(v)
    return round(v, DECIMALS[name])


def quantile(values, q):
    """Linear between neighbours, as d3 and numpy by default."""
    v = sorted(values)
    at = q * (len(v) - 1)
    i = int(at)
    return v[i] + (at - i) * (v[min(i + 1, len(v) - 1)] - v[i])


def presets(labels, values, step, digits):
    """The middle 80 % of each group to the nearest step; Androgynous is what lies between."""
    near = lambda x: round(
        math.floor(x / step + 0.5) * step, digits
    ) if digits else int(math.floor(x / step + 0.5)) * step  # noqa: E731
    ends = {
        g: [
            near(quantile([v for v, x in zip(values, labels) if x == g], q))
            for q in (0.1, 0.9)
        ]
        for g in "MF"
    }
    return {"masc": ends["M"], "andro": [ends["M"][1], ends["F"][0]], "fem": ends["F"]}


def build():
    voices = map_voices(list(dev_rows()))
    clips = load(CLIPS)["clips"]
    values = {name: [] for name in measures.CUES}
    for r in voices:
        for name, v in voice_values(r).items():
            values[name].append(shown(name, v))
    labels = [r["_label"] for r in voices]
    table = {
        "schema": "vocalotl-voices/1",
        "source": "data/reference/build.py from data/cues/*.speakers.v3.jsonl, dev folds of data/splits/m3_speakers.json",
        "labels": "corpus metadata label (LibriSpeech SPEAKERS.TXT, VCTK speaker-info), not self-identification",
        "n": len(voices),
        "label": labels,
        "corpus": [CORPORA[r["corpus"]] for r in voices],
        "clip": [
            "%s-%s" % (r["corpus"], r["speaker"]) if r["_key"] in clips else ""
            for r in voices
        ],
        "dur": [clips.get(r["_key"], {}).get("dur_s", 0) for r in voices],
        "values": values,
        "heard": heard_of(voices),
    }
    constants = {
        "about": "Generated by data/reference/build.py. Do not edit.",
        "pitch_presets_hz": presets(labels, values["f0_med"], PITCH_STEP_HZ, 0),
        "resonance_presets_scale": presets(labels, values["ln_s"], SCALE_STEP, 2),
        "take_error": load("bench/map_dimensions_frozen.json")["sigma_e"],
    }
    return {VOICES: table, CONSTANTS: constants}


def text(data):
    return (
        json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        + "\n"
    )


def main(argv):
    for path, data in build().items():
        full = os.path.join(REPO, path)
        if "--check" in argv:
            if not os.path.exists(full) or read(path) != text(data):
                raise Stale(
                    "%s is out of date: run python3 -I data/reference/build.py" % path
                )
        else:
            with open(full, "w", encoding="utf-8") as f:
                f.write(text(data))
            print(path)


if __name__ == "__main__":
    main(sys.argv[1:])
