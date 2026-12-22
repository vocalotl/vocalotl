"""Synthetic test of score.py (no audio): known shifts give the expected P95 and categories. python3 -I test_score.py"""

import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import score  # noqa: E402


def line(
    tid, cond, f0_st, scale, h, cpps, n_corr=200, n_cpps=2000, snr=25.0, tokens=40
):
    return {
        "kind": "utterance",
        "speaker": tid,
        "utt": cond,
        "status": "ok",
        "cues": {
            "f0g_uncensored_frames": 1500,
            "f0g_median_st_re100": f0_st,
            "f0g_p90_st_re100": f0_st + 3,
            "f0g_sd_st": 2.0,
            "scale": scale,
            "scale_ci95": [scale * 0.98, scale * 1.02],
        },
        "dsp": {
            "f0": {"track": [100 * 2 ** (f0_st / 12)] * 300},
            "formants": {"criterion": "fuse", "tokens_used": tokens},
            "weight": {
                "h1h2_star_db": h,
                "n_frames_corrected": n_corr,
                "cpps_praat_vowels_db": cpps,
                "cpps_praat_vowels_frames": n_cpps,
            },
        },
        "quality": {"snr_db": snr},
    }


def main():
    takes, L = {}, []
    for i in range(40):
        tid = f"s{i}"
        takes[tid] = {"corpus": "vctk", "sex": "F", "units": []}
        L.append(line(tid, "clean", 5.0, 1.0, 3.0, 14.0))
        # cond a: pitch +4 st for all (fatal), weight +3 dB (caveat), breath -0.5 (note), resonance +1% (note)
        L.append(line(tid, "a", 9.0, 1.01, 6.0, 13.5))
        # cond b: weight unusable (lost), the rest unchanged
        L.append(line(tid, "b", 5.0, 1.0, 3.0, 14.0, n_corr=10))
    cond = {
        "order": ["clean", "a", "b"],
        "conditions": {
            "clean": ["clean", "-", None],
            "a": ["x", "a", "clean"],
            "b": ["x", "b", "clean"],
        },
    }
    with tempfile.TemporaryDirectory() as d:
        json.dump(cond, open(f"{d}/c.json", "w"))
        json.dump(takes, open(f"{d}/t.json", "w"))
        open(f"{d}/cues.jsonl", "w").write("".join(json.dumps(x) + "\n" for x in L))
        subprocess.run(
            [
                sys.executable,
                "-I",
                os.path.join(HERE, "score.py"),
                f"{d}/c.json",
                f"{d}/t.json",
                f"{d}/o.md",
                f"{d}/cues.jsonl",
            ],
            check=True,
            capture_output=True,
        )
        r = json.load(open(f"{d}/o.md.json"))["cells"]
    assert r["a|pitch"]["cat"] == "fatal" and abs(r["a|pitch"]["p95"] - 4.0) < 1e-9
    assert (
        r["a|weight"]["cat"] == "caveat"
        and r["a|breath"]["cat"] == "note"
        and r["a|res"]["cat"] == "note"
    )
    assert abs(r["a|res"]["p95"] - 100 * __import__("math").log(1.01)) < 1e-9
    assert r["a|var"]["cat"] == "-"
    assert r["b|weight"]["n"] == 0 and r["b|weight"]["lost"] == 40
    # pitch interval: a constant track gives a zero-width range; resonance range +-2% -> |s|/half ~ 0.5
    assert abs(r["a|res"]["ratio_median"] - 0.4975) < 0.01, r["a|res"]
    assert (
        score.category(3.0, 2.6) == "fatal"
        and score.category(1.4, 2.6) == "caveat"
        and score.category(1.3, 2.6) == "note"
    )
    print("ok")


if __name__ == "__main__":
    main()
