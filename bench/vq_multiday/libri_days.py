"""Multi-day takes from LibriSpeech (CC BY 4.0) for docs/research/prereg-vq-multiday.md: one take per listed chapter (a chapter
is one LibriVox recording sitting; different chapters stand in for different days), written as a vocalotl-cues manifest.

    python3 -I libri_days.py SPEAKERS.json --subset train-other-500 --shard K --shards N --work WORK

SPEAKERS.json: bench/vq_multiday/speakers.json (pick.py). Audio: the Hugging Face parquet copy of LibriSpeech, shard K of N
(contiguous file groups; crates/pipeline/adapters/librispeech.py `iter_hf`). Take of a chapter: its utterances in id order
(reading order) from the first until the take holds at least MIN_S seconds; a chapter with less is skipped (counted).
Manifest speaker id `<speaker>-<chapter>`; meta sex (the split's label), subset, chapter, project. Prints counts only."""

import argparse, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "crates", "pipeline", "adapters"))
sys.path.insert(0, os.path.join(HERE, "..", "vq_sameday"))
import common  # noqa: E402
from libri_halves import flac_seconds  # noqa: E402

MIN_S = 34.0  # as the same-day study (about one Rainbow Passage read)


def take(utts, min_s=MIN_S):
    """utts: {utt id: (flac bytes, text)} of one chapter -> [utt ids] of the take in reading order, or None if too short."""
    out, acc = [], 0.0
    for u in sorted(utts, key=lambda x: int(x.split("-")[-1])):
        out.append(u)
        acc += flac_seconds(utts[u][0])
        if acc >= min_s:
            return out
    return None


def write_speaker(man, spk, info, chs, counts):
    for ch in info["chapters"]:
        utts = chs.get(ch)
        if not utts:
            counts["chapter_missing"] += 1
            continue
        ids = take(utts)
        if ids is None:
            counts["chapter_too_short"] += 1
            continue
        for u in ids:
            man.add(
                "librispeech",
                f"{spk}-{ch}",
                u,
                utts[u][0],
                "flac",
                utts[u][1],
                {
                    "sex": info["sex"],
                    "subset": info["subset"],
                    "chapter": ch,
                    "project": info["project"][ch],
                },
            )
        counts["takes"] += 1
    counts["speakers"] += 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("speakers")
    common.add_common_args(ap)
    a = ap.parse_args()
    lst = {
        k: v
        for k, v in json.load(open(a.speakers))["speakers"].items()
        if v["subset"] == a.subset
    }
    import librispeech as ls

    man = common.Manifest(a.work)
    counts = {"speakers": 0, "takes": 0, "chapter_missing": 0, "chapter_too_short": 0}
    cur, chs = None, {}
    for r in ls.iter_hf(a):
        spk = str(r["speaker_id"])
        if spk != cur:
            if cur in lst:
                write_speaker(man, cur, lst[cur], chs, counts)
            cur, chs = spk, {}
        if spk in lst and str(r["chapter_id"]) in lst[spk]["project"]:
            chs.setdefault(str(r["chapter_id"]), {})[r["id"]] = (
                r["audio"]["bytes"],
                r["text"],
            )
    if cur in lst:
        write_speaker(man, cur, lst[cur], chs, counts)
    man.close()
    print(json.dumps(counts))


if __name__ == "__main__":
    main()
