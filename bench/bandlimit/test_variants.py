"""Synthetic inputs for variants.py (white noise; no corpus). python3 -I -m pytest bench/bandlimit/test_variants.py -q"""

import json, os, sys, tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import variants  # noqa: E402


def band_db(x, rate, lo, hi):
    p = np.abs(np.fft.rfft(x[: 1 << 16])) ** 2
    f = np.fft.rfftfreq(min(len(x), 1 << 16), 1 / rate)
    return 10 * np.log10(p[(f >= lo) & (f < hi)].mean() + 1e-30)


def test_each_version_cuts_where_it_says():
    rng = np.random.default_rng(1)
    x = (0.05 * rng.standard_normal(48000 * 3)).astype(np.float32)
    v = variants.variants(x, 48000)
    assert sorted(v) == [
        "clean16",
        "clean48",
        "link16_48",
        "lp4_16",
        "lp5_16",
        "lp7_48",
        "tel16",
    ]
    assert all(r == 16000 for k, (_, r) in v.items() if k.endswith("16"))
    ref = band_db(v["clean16"][0], 16000, 1000, 3000)
    assert (
        abs(band_db(v["clean16"][0], 16000, 5500, 7000) - ref) < 1.5
    )  # white stays white
    # ffmpeg's resampler: about 54 dB stopband, transition to 4.5 kHz (8 kHz link) and 9 kHz (16 kHz link)
    assert band_db(v["lp4_16"][0], 16000, 4500, 7000) < ref - 45
    assert abs(band_db(v["lp4_16"][0], 16000, 1000, 3000) - ref) < 1.5
    assert (
        band_db(v["tel16"][0], 16000, 3700, 7000) < ref - 45
        and band_db(v["tel16"][0], 16000, 20, 150) < ref - 30
    )
    assert band_db(v["lp5_16"][0], 16000, 5400, 7000) < ref - 50
    assert abs(band_db(v["lp5_16"][0], 16000, 1000, 4500) - ref) < 1.5
    ref48 = band_db(v["clean48"][0], 48000, 1000, 6000)
    assert len(v["link16_48"][0]) == len(x) and v["link16_48"][1] == 48000
    assert band_db(v["link16_48"][0], 48000, 9500, 20000) < ref48 - 45
    assert abs(band_db(v["link16_48"][0], 48000, 1000, 6000) - ref48) < 1.5
    assert band_db(v["lp7_48"][0], 48000, 7400, 20000) < ref48 - 50
    assert abs(band_db(v["lp7_48"][0], 48000, 1000, 6500) - ref48) < 1.5


def test_a_16_khz_take_has_no_wideband_versions_and_the_manifest_lists_every_file():
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, "takes")
        os.makedirs(os.path.join(src, "wav"))
        rng = np.random.default_rng(2)
        rows = []
        for tid, rate in (("a", 16000), ("b", 44100)):
            p = os.path.join(src, "wav", tid + ".wav")
            variants.write_wav(
                p, (0.05 * rng.standard_normal(rate)).astype(np.float32), rate
            )
            rows.append(
                json.dumps({"id": tid, "group": "cv", "speaker": "s" + tid, "wav": p})
            )
        open(os.path.join(src, "manifest.jsonl"), "w").write("\n".join(rows) + "\n")
        variants.main.__globals__["sys"].argv = [
            "variants.py",
            src,
            os.path.join(d, "out"),
        ]
        variants.main()
        m = [json.loads(l) for l in open(os.path.join(d, "out", "manifest.jsonl"))]
        assert sorted(r["variant"] for r in m if r["id"] == "a") == [
            "clean16",
            "lp4_16",
            "lp5_16",
            "tel16",
        ]
        assert {
            r["rate"] for r in m if r["id"] == "b" and r["variant"].endswith("48")
        } == {44100}
        assert sorted(r["variant"] for r in m if r["id"] == "b") == [
            "clean16",
            "clean48",
            "link16_48",
            "lp4_16",
            "lp5_16",
            "lp7_48",
            "tel16",
        ]
        assert all(os.path.exists(r["wav"]) for r in m)
