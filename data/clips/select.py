#!/usr/bin/env python3
"""Choose the clip of every map voice (rules and reasons: data/clips/README.md). The same rule for every voice; no label is read.

  select.py LS.utterances.v3.jsonl.gz VCTK.utterances.v3.jsonl.gz            writes selection.json
  select.py LS... VCTK... --candidates N --out candidates.json               the N best runs of each voice, for match.py to measure

The utterance tables are the release `cues-v3`. match.json (from match.py) says how much each part sounds like the voice's other recordings; choosing
stops when a run it needs has not been measured. Voices of the locked test fold are skipped before their line is parsed."""

import argparse, collections, gzip, json, math, os, re, statistics, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
import measures

ROOT = os.path.join(HERE, "../..")
RELEASE = "clips-v3"  # where clips.yml publishes the clips and the site takes them from; a new name for every new selection
TARGET_S = 15.0  # longest clip, gaps included
LEAST_S = 8.0  # shortest clip
GAP_S = 0.3
BAND_DB = 10 * math.log10(2)  # twice the noise power
PITCH_ST = 1.0  # furthest the clip's pitch may be from the voice's dot, semitones
CLIPPED = 0.001  # largest share of clipped samples where a voice has nothing cleaner
SAME_VOICE = 0.511  # least similarity of a part to the voice's other recordings (data/validation/README.md)
RAINBOW = range(6, 25)  # VCTK utterances of the Rainbow Passage
CORPORA = ("librispeech", "vctk")


def map_voices():
    """{"corpus/speaker": pitch of its dot} of the voices on the map: dev folds, not excluded, pitch and resonance measured."""
    with open(f"{ROOT}/data/splits/m3_speakers.json", encoding="utf-8") as f:
        split = json.load(f)["speakers"]
    with open(f"{ROOT}/data/validation/exclusions.json", encoding="utf-8") as f:
        excluded = set(json.load(f)["speakers"])
    dev = {f"{s['corpus']}/{s['speaker']}" for s in split if s["fold"] not in ("test", "excluded")} - excluded
    out = {}
    for corpus in CORPORA:
        with open(f"{ROOT}/data/cues/{corpus}.speakers.v3.jsonl", encoding="utf-8") as f:
            for key, r in rows(f, corpus, dev):
                v = measures.values(r["cues"]) if r["status"] == "ok" else {}
                if v and math.isfinite(v["f0_med"]) and math.isfinite(v["ln_s"]):
                    out[key] = v["f0_med"]
    return out


def rows(lines, corpus, want):
    """(key, row) of the wanted voices; other lines are not parsed."""
    speaker = re.compile(r'"speaker":\s*"([^"]+)"')
    for line in lines:
        m = speaker.search(line)
        if m and f"{corpus}/{m.group(1)}" in want:
            yield f"{corpus}/{m.group(1)}", json.loads(line)


def clean(r, clipped=0):
    """(snr, duration) of a clean utterance (status ok, at most this share of clipped samples, SNR known), else None."""
    q = r.get("quality") or {}
    snr = q.get("snr_db")
    if r.get("status") != "ok" or snr is None or q.get("clip_frac", 1) > clipped or not q.get("duration_s"):
        return None
    return snr, q["duration_s"]


def utterance(corpus, r):
    """The utterance as the rule sees it, or None if it is not usable even for a voice with nothing better."""
    c = clean(r, CLIPPED)
    if not c:
        return None
    utt = r["utt"]
    if corpus == "librispeech":
        _, group, idx = utt.split("-")
        idx = int(idx)
    else:
        idx = int(utt.split("_")[1])
        group = "rainbow" if idx in RAINBOW else "stella" if idx < 6 else "other"
    pitch, voiced_s = measures.part_pitch(r["cues"])
    return {"utt": utt, "group": group, "idx": idx, "snr": c[0], "dur": c[1], "pitch": pitch, "voiced_s": voiced_s, "clean": clean(r) is not None}


def total_s(run):
    return sum(u["dur"] for u in run) + GAP_S * (len(run) - 1)


def acceptable(utts):
    """Utterances with at most twice the noise power of the voice's median utterance."""
    least = statistics.median(u["snr"] for u in utts) - BAND_DB
    return [u for u in utts if u["snr"] >= least]


def candidates(utts, dot):
    """(runs, lenient): `ranked` over the clean utterances; if that gives none, also with a few clipped samples or under 2 s of voicing."""
    runs = ranked([u for u in utts if u["clean"]], dot, measures.least_voiced_s())
    return (runs, False) if runs else (ranked(utts, dot, 0), True)


def ranked(utts, dot, least_voiced_s):
    """Every run that may be this voice's clip, best first. dot: the voice's plotted pitch."""
    pools = [[u for u in utts if u["group"] == "rainbow"], [u for u in utts if u["group"] != "rainbow"]]
    out = []
    for first, pool in enumerate(pools):
        rainbow = first == 0
        groups = collections.defaultdict(list)
        for u in acceptable(pool) if pool else []:
            groups[u["group"]].append(u)
        found = []
        for items in groups.values():
            items.sort(key=lambda u: u["idx"])
            for a in range(len(items)):
                for b in range(a, len(items)):
                    run = items[a : b + 1]
                    if run[-1]["idx"] - run[0]["idx"] != b - a or total_s(run) > TARGET_S:
                        break
                    pitch = measures.pooled_pitch([(u["pitch"], u["voiced_s"]) for u in run], least_voiced_s)
                    if total_s(run) >= LEAST_S and abs(pitch - dot) <= PITCH_ST:  # false for a pitch of NaN
                        snr = sum(u["snr"] for u in run) / len(run)
                        found.append(((-math.floor(total_s(run)), run[0]["idx"] if rainbow else -snr, run[0]["utt"]), run, pitch))
        found.sort(key=lambda x: x[0])
        out += [(run, pitch) for _, run, pitch in found]
    return out


def choose(runs, match):
    """The best run whose every part sounds like the voice, and how many better ones did not. Raises KeyError for a part not measured."""
    for n, (run, pitch) in enumerate(runs):
        if all(match[u["utt"]] >= SAME_VOICE for u in run):
            return run, pitch, n
    return None, None, len(runs)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("tables", nargs=2)
    ap.add_argument("--match", default=os.path.join(HERE, "match.json"))
    ap.add_argument("--candidates", type=int, default=0)
    ap.add_argument("--out", default=os.path.join(HERE, "selection.json"))
    a = ap.parse_args()
    dots = map_voices()
    utts = collections.defaultdict(list)
    for corpus, path in zip(CORPORA, a.tables):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            for key, r in rows(f, corpus, dots):
                u = utterance(corpus, r)
                if u:
                    utts[key].append(u)
    runs, lenient = {}, set()
    for k in dots:
        runs[k], last = candidates(utts[k], dots[k])
        if last:
            lenient.add(k)
    without = [k for k in dots if not runs[k]]
    if a.candidates:
        res = {k: sorted({u["utt"] for run, _ in runs[k][: a.candidates] for u in run}) for k in dots}
        with open(a.out, "w", encoding="utf-8") as f:
            json.dump(res, f, indent=0)
        print(len(dots), "voices;", sum(map(len, res.values())), "candidate parts;", len(without), "voices without a run:", without)
        return
    with open(a.match, encoding="utf-8") as f:
        match = json.load(f)["parts"]
    clips, passed_over = {}, 0
    for k in dots:
        run, pitch, n = choose(runs[k], match)
        if run is None:
            without += [k] * (k not in without)
            continue
        passed_over += n > 0
        clips[k] = {
            "parts": [u["utt"] for u in run],
            "snr_db": [round(u["snr"], 2) for u in run],
            "dur_s": round(total_s(run), 2),
            "pitch_st": round(pitch, 3),
            **({"lenient": True} if k in lenient else {}),
        }
    if without:
        sys.exit(f"no clip for {without}")
    out = {
        "schema": "vocalotl-clips-selection/3",
        "release": RELEASE,
        "longest_s": TARGET_S,
        "least_s": LEAST_S,
        "gap_s": GAP_S,
        "pitch_st": PITCH_ST,
        "same_voice": SAME_VOICE,
        "clips": clips,
    }
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=0)
        f.write("\n")
    print(
        len(clips),
        "voices;",
        passed_over,
        "take a later run because a part of a better one sounds like another voice;",
        len(lenient),
        "have only lenient runs",
    )


if __name__ == "__main__":
    main()
