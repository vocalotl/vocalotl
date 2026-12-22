"""Synthetic check of bands.py and libri_days.py helpers (no audio, no real data). python3 -I bench/vq_multiday/test_bands.py"""

import json, math, os, random, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bands  # noqa: E402
from libri_days import take  # noqa: E402


def line(spk, ch, h1h2, cpps, f0_st, scale, nw=300, nc=2000, nf=500, status="ok"):
    return {
        "kind": "speaker",
        "speaker": f"{spk}-{ch}",
        "status": status,
        "cues": {
            "f0g_median_st_re100": f0_st,
            "f0g_median_hz": 100 * 2 ** (f0_st / 12),
            "f0g_uncensored_frames": nf,
            "scale": scale,
        },
        "dsp": {
            "weight": {
                "h1h2_star_db": h1h2,
                "n_frames_corrected": nw,
                "cpps_praat_vowels_db": cpps,
                "cpps_praat_vowels_frames": nc,
            }
        },
    }


def make(
    d,
    n,
    sd_w,
    sd_c,
    n_ch=4,
    seed=1,
    subset=lambda i: "train-clean-360" if i % 4 < 2 else "train-other-500",
):
    """n speakers, n_ch chapters each; reading = speaker mean + N(0, sd) per day."""
    rng = random.Random(seed)
    spk, cues = {}, os.path.join(d, f"cues{seed}.jsonl")
    with open(cues, "w") as fo:
        for i in range(n):
            chs = [str(1000 + 10 * i + k) for k in range(n_ch)]
            spk[str(i)] = {
                "sex": "F" if i % 2 else "M",
                "subset": subset(i),
                "chapters": chs,
                "project": {c: str(i if k < 2 else i + 1) for k, c in enumerate(chs)},
            }
            w, c, p = rng.gauss(5, 4), rng.gauss(14, 1.5), rng.gauss(8, 3)
            for ch in chs:
                fo.write(
                    json.dumps(
                        line(
                            i,
                            ch,
                            w + rng.gauss(0, sd_w),
                            c + rng.gauss(0, sd_c),
                            p + rng.gauss(0, 0.3),
                            1.0,
                        )
                    )
                    + "\n"
                )
                fo.write(
                    json.dumps({"kind": "utterance", "speaker": f"{i}-{ch}"}) + "\n"
                )
    sp = os.path.join(d, f"speakers{seed}.json")
    json.dump({"speakers": spk}, open(sp, "w"))
    return sp, cues


def flac(seconds, rate=16000):
    si = bytearray(34)
    total = int(seconds * rate)
    si[10], si[11], si[12] = rate >> 12, (rate >> 4) & 0xFF, (rate & 0xF) << 4
    si[13] = (total >> 32) & 0xF
    si[14:18] = (total & 0xFFFFFFFF).to_bytes(4, "big")
    return b"fLaC" + b"\x00\x00\x00\x22" + bytes(si)


def main():
    bands.DRAWS = 300  # speed; the registered 2,000 draws are used on the real data
    d = tempfile.mkdtemp()
    # band of e = x4 - mean(x1..x3) with iid day noise sd: 1.96 * sd * sqrt(4/3)
    sp, cues = make(d, 600, 2.0, 0.6, n_ch=5)
    res = bands.analyse(bands.load(sp, [cues]))
    for s in ("F", "M"):
        c = res["weight"][s]
        assert c["primary"]["n"] == 300 and c["gated"] == 0, c
        assert abs(c["primary"]["band"] - 1.96 * 2.0 * math.sqrt(4 / 3)) < 0.3, c[
            "primary"
        ]["band"]
        lo, hi = c["primary"]["band_ci"]
        assert lo < c["primary"]["band"] < hi
        assert abs(c["pair"]["band"] - 1.96 * 2.0 * math.sqrt(2)) < 0.35, c["pair"][
            "band"
        ]
        assert abs(c["pair"]["as_baseline3"] - c["primary"]["band"]) < 0.4
        assert c["day5"]["n"] == 300
        assert (
            c["same_project"]["n"] == 0 and c["mixed_project"]["n"] == 300
        )  # chapters 3, 4 are another project
        assert (
            abs(res["breath"][s]["primary"]["band"] - 1.96 * 0.6 * math.sqrt(4 / 3))
            < 0.1
        )
    dec = bands.decide(res, "weight")
    ups = [res["weight"][k]["primary"]["band_ci"][1] for k in ("all", "F", "M")]
    assert res["weight"]["all"]["primary"]["n"] == 600
    assert (
        dec["rule"] == 4
        and not dec["provisional"]
        and dec["band"] == math.ceil(max(ups) * 10) / 10
    ), (dec, ups)
    # rule 2: day noise no larger than same-day -> no change
    sp2, cues2 = make(d, 200, 0.5, 0.2, seed=2)
    r2 = bands.analyse(bands.load(sp2, [cues2]))
    assert (
        bands.decide(r2, "weight")["rule"] == 2
        and bands.decide(r2, "weight")["band"] is None
    )
    # rule 3: subsets disagree (other-500 speakers noisier) -> new band, still provisional
    sp3, cues3 = make(d, 400, 2.0, 0.6, seed=3)
    j = json.load(open(sp3))
    rows = bands.load(sp3, [cues3])
    rng = random.Random(9)
    for k, r in rows.items():
        if r["subset"] == "train-other-500":
            for _, _, l in r["takes"]:
                l["dsp"]["weight"]["h1h2_star_db"] += rng.gauss(0, 4)
    r3 = bands.analyse(rows)
    d3 = bands.decide(r3, "weight")
    assert d3["rule"] == 3 and d3["provisional"] and d3["band"] is not None, d3
    # app rules: suppressed takes are skipped (the next chapter becomes the reading), pitch gate drops, too few -> rule 1
    spk = {
        "a": {
            "sex": "F",
            "subset": "train-clean-360",
            "chapters": ["1", "2", "3", "4", "5"],
            "project": dict.fromkeys("12345", "p"),
        }
    }
    ls = [
        line("a", "1", 1, 14, 8, 1.0),
        line("a", "2", 2, 14, 8, 1.0, nw=149),
        line("a", "3", 3, 14, 8, 1.0),
        line("a", "4", 5, 14, 8, 1.0),
        line("a", "5", 9, 14, 12.5, 1.0),
    ]
    p = os.path.join(d, "s.jsonl")
    open(p, "w").write("\n".join(json.dumps(x) for x in ls) + "\n")
    json.dump({"speakers": spk}, open(os.path.join(d, "s.json"), "w"))
    row = bands.load(os.path.join(d, "s.json"), [p])["a"]
    u = bands.unit(row, "weight")
    assert u["usable"] == 4 and u.get("gated") and "e" not in u, (
        u
    )  # reading 4 (chapter 5) is 4.5 st away
    assert u["d"] == 2  # chapters 1 and 3
    u = bands.unit(row, "breath")
    assert (
        u["usable"] == 5 and abs(u["e"] - 0) < 1e-9 and "e5" not in u
    )  # chapter 5 gated as day 5
    assert bands.unit(row, "pitch")["e5"] == 12.5 - 8
    r1 = bands.analyse(bands.load(os.path.join(d, "s.json"), [p]))
    assert bands.decide(r1, "weight")["rule"] == 1
    assert "not scorable" in bands.markdown(r1)
    # takes: reading order by utterance number, at least 34 s
    utts = {
        "1-2-0010": (flac(20), "x"),
        "1-2-0002": (flac(20), "y"),
        "1-2-0001": (flac(10), "z"),
    }
    assert take(utts) == ["1-2-0001", "1-2-0002", "1-2-0010"]
    assert take({"1-2-0001": (flac(33.9), "z")}) is None
    print("ok")


if __name__ == "__main__":
    main()
