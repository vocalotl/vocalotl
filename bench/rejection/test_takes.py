"""Synthetic inputs for takes.py (tones, a five-word dictionary; no corpus). python3 -I -m pytest bench/rejection/test_takes.py -q"""

import json, os, sys, tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import takes  # noqa: E402

DICT = "the DH AH0\nsun S AH1 N\nis IH1 Z\nwarm W AO1 R M\nrain R EY1 N\n"


def setup_module():
    d = tempfile.mkdtemp()
    open(os.path.join(d, "cmu.dict"), "w").write(DICT)
    os.environ["CMUDICT"] = os.path.join(d, "cmu.dict")
    takes.CMU = None


def tone(s, rate=16000):
    return (0.1 * np.sin(np.arange(int(s * rate)) * 0.05)).astype(np.float32)


def test_vocabulary():
    assert takes.in_vocab("The sun is warm.")
    assert not takes.in_vocab("The sun is 2 warm")
    assert not takes.in_vocab("the moon")
    assert takes.graph_of("the sun").count(";") == 1


def test_cv_takes_the_largest_session_in_clip_order_until_34_s():
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, "cv")
        os.makedirs(os.path.join(w, "wav"))
        rows = []
        # session 0: 3 clips; session 1: 12 clips of 4 s (the larger), one out of vocabulary, one at another rate
        for k, (sess, n, text, rate) in enumerate(
            [(0, 100 + i, "the sun is warm", 48000) for i in range(3)]
            + [
                (
                    1,
                    900000 + i,
                    "the moon" if i == 2 else "the rain is warm",
                    32000 if i == 5 else 48000,
                )
                for i in range(12)
            ]
        ):
            rel = f"wav/abc_common_voice_en_{n}.wav"
            takes.write_wav(os.path.join(w, rel), tone(4, rate), rate)
            rows.append(
                "\t".join(
                    [
                        "commonvoice",
                        "abcd",
                        f"common_voice_en_{n}",
                        rel,
                        text,
                        f"sex=F;session={sess};session_clips={3 if sess == 0 else 12}",
                    ]
                )
            )
        open(os.path.join(w, "manifest.tsv"), "w").write("\n".join(rows) + "\n")
        o = takes.Out(os.path.join(d, "out"))
        takes.cv(w, o)
        o.close()
        m = [json.loads(l) for l in open(os.path.join(d, "out", "manifest.jsonl"))]
        assert len(m) == 1 and m[0]["group"] == "cv" and "graph" in m[0]
        rate, x = takes.read_wav(m[0]["wav"])
        assert rate == 48000 and len(x) == 9 * 4 * 48000  # 9 clips of 4 s reach 36 s
        assert open(m[0]["graph"]).read().count(";") == 9 * 4 - 1
        b = json.load(open(os.path.join(d, "out", "build.json")))
        assert (
            b["clips skipped cv: out of vocabulary"] == 1
            and b["clips skipped cv: another sample rate"] == 1
        )


def test_vctk_needs_all_six_sentences_and_runs_the_wrong_texts_on_mic1():
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, "vw", "wav"))
        for spk, ns in (("p250", range(6, 12)), ("p251", range(6, 11))):
            for n in ns:
                for mic in ("mic1", "mic2"):
                    takes.write_wav(
                        os.path.join(d, "vw", "wav", f"{spk}_{n:03d}_{mic}.wav"),
                        tone(3),
                        16000,
                    )
        o = takes.Out(os.path.join(d, "out"))
        takes.vctk(os.path.join(d, "vw"), o)
        o.close()
        m = {
            r["id"]: r
            for r in map(json.loads, open(os.path.join(d, "out", "manifest.jsonl")))
        }
        assert sorted(m) == ["vctk_mic1_p250", "vctk_mic2_p250"]
        assert m["vctk_mic1_p250"]["passage"] == "rainbow" and m["vctk_mic1_p250"][
            "cross"
        ] == ["storm", "wind", "bakery"]
        assert "cross" not in m["vctk_mic2_p250"]
