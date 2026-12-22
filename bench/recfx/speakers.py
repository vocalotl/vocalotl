"""Speakers of the recording-problems study (docs/research/prereg-recording-problems.md).

    python3 -I bench/recfx/speakers.py > bench/recfx/speakers.json

VCTK: the live-tracking split of the VCTK dev speakers with every locked-list speaker removed (bench/livetrack/speakers.json:
16 explore, 50 confirm), reused as it is. LibriSpeech dev-clean and dev-other: speakers in a dev fold (0-4) of
data/splits/m3_speakers.json, not named in any locked list under bench/real/ (test_list.json libri_dev_clean, test_list_v2.json
libri_test_other, m3b_test_list_v3.json libri; conservative: any id under those keys), ordered per sex by
sha256("20261221:recfx:<speaker>"); the first 4 per sex explore, the rest confirm. Prints the list JSON; reads no audio."""

import hashlib, json, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
J = lambda p: json.load(open(os.path.join(ROOT, p)))


def locked_ids():
    out = set()
    t1, t2, t3 = (
        J("bench/real/test_list.json"),
        J("bench/real/test_list_v2.json"),
        J("bench/real/m3b_test_list_v3.json"),
    )
    out |= (
        set(t1["vctk"])
        | set(t1["libri_dev_clean"])
        | set(t2["vctk"])
        | set(t2["libri_test_other"])
        | set(t3["libri"])
    )
    return out


def main():
    lt = J("bench/livetrack/speakers.json")
    lock = locked_ids()
    vx, vc = list(lt["explore"]), list(lt["confirm"])
    assert not (set(vx) | set(vc)) & lock
    sp = J("data/splits/m3_speakers.json")["speakers"]
    el = [
        s
        for s in sp
        if s["corpus"] == "librispeech"
        and s["subset"] in ("dev-clean", "dev-other")
        and str(s["fold"]) not in ("test", "excluded")
        and s["speaker"] not in lock
    ]
    key = lambda s: hashlib.sha256(
        f"20261221:recfx:{s['speaker']}".encode()
    ).hexdigest()
    lx, lc, lsex, lsub = [], [], {}, {}
    for sex in ("F", "M"):
        g = sorted((s for s in el if s["label"] == sex), key=key)
        lx += [s["speaker"] for s in g[:4]]
        lc += [s["speaker"] for s in g[4:]]
        for s in g:
            lsex[s["speaker"]], lsub[s["speaker"]] = sex, s["subset"]
    print(
        json.dumps(
            {
                "rule": __doc__.split("\n\n")[2].replace("\n", " "),
                "vctk": {
                    "explore": vx,
                    "confirm": vc,
                    "sex": {k: lt["sex"][k] for k in vx + vc},
                },
                "librispeech": {
                    "explore": lx,
                    "confirm": lc,
                    "sex": lsex,
                    "subset": lsub,
                },
                "n_locked_ids": len(lock),
            },
            indent=1,
            sort_keys=True,
        )
    )


if __name__ == "__main__":
    main()
