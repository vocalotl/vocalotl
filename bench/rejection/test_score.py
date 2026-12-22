"""Synthetic lines for score.py (no audio, no corpus). python3 -I -m pytest bench/rejection/test_score.py -q"""

import json, os, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score  # noqa: E402


def take(group, spk, fatal=None, fatals=None, snr=25.0, excluded=None, error=None):
    r = {
        "id": f"{group}_{spk}",
        "group": group,
        "speaker": spk,
        "fatal": fatal,
        "snrDb": snr,
        "excluded": excluded or {},
    }
    if fatal:
        r["fatals"] = fatals or [fatal]
    if error:
        r["error"] = error
    return r


def test_not_saved_recount_under_a_lower_limit():
    noisy = take("cv", "a", "noise", snr=13.0)
    both = take("cv", "b", "noise", ["noise", "text"], snr=13.0)
    assert score.not_saved(noisy) and score.not_saved(both)
    assert not score.not_saved(noisy, 13) and score.not_saved(noisy, 14)
    assert score.not_saved(both, 10)  # another fatal reason stays
    assert score.not_saved(take("cv", "c", error="boom"), 10)
    assert not score.not_saved(take("cv", "d"))


def classes(cv_noisy, n=100):
    c = {k: [take(k, f"s{i}") for i in range(n)] for k in score.CLASSES}
    for i in range(cv_noisy):
        c["cv"][i] = take("cv", f"s{i}", "noise", snr=12.5 + (i % 2))
    return c


def test_pass_needs_overall_2pct_and_every_class_5pct():
    assert score.decide(classes(0))["pass"]
    assert score.decide(classes(5))["pass"]  # cv 5%, overall 1%
    d = score.decide(classes(6))  # cv 6% > 5%
    assert not d["pass"]
    # the takes sit at 12.5 and 13.5 dB: 13 dB keeps three of them (3%) and passes; 14 dB keeps none
    assert d["cut"] == 13 and d["passes_after"]


def test_no_limit_passes_goes_to_the_floor_when_it_helps():
    c = classes(0)
    for i in range(10):
        c["cv"][i] = take("cv", f"s{i}", "noise", snr=8.0)
    d = score.decide(c)
    assert (
        not d["pass"] and d["cut"] == 15 and not d["passes_after"]
    )  # 10 dB changes nothing for 8 dB takes
    for i in range(10):
        c["cv"][i] = take("cv", f"s{i}", "noise", snr=11.0 if i < 3 else 8.0)
    d = score.decide(c)
    assert d["cut"] == 10 and not d["passes_after"]


def test_small_classes_are_not_judged():
    c = classes(0)
    c["vctk_mic2"] = [take("vctk_mic2", "x", "text")] * 5
    o, rs, ok = score.verdict(c)
    assert ok and "vctk_mic2" not in rs


def test_writes_pooled_tables_without_ids():
    rows = [
        take(k, f"spk{i}", excluded={"breath": "noise"} if i % 4 == 0 else {})
        for k in score.CLASSES
        for i in range(30)
    ]
    rows[0] = take("vctk_mic1", "spk0", "short", snr=None)
    rows.append({**take("vctk_mic1", "spk1", "text"), "cross": "storm"})
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "r.jsonl")
        open(p, "w").write("\n".join(json.dumps(r) for r in rows) + "\n")
        subprocess.run(
            [sys.executable, "-I", score.__file__, f"{d}/o.md", f"{d}/o.json", p],
            check=True,
            capture_output=True,
        )
        md = open(f"{d}/o.md").read()
        res = json.load(open(f"{d}/o.json"))
    assert "spk" not in md and "spk" not in json.dumps(res)
    assert res["classes"]["vctk_mic1"]["first_reason"]["short"] == 1
    assert res["cross"] == {"n": 1, "not_saved": 1, "reasons": {"text": 1}}
    assert "Wrong-text guard" in md and "**Pass**" in md


def test_pooled_speakers_count_distinct_people():
    assert score.person(take("vctk_mic1", "p1")) == score.person(
        take("vctk_mic2", "p1")
    )
    assert score.person(take("libri_dev-clean", "7")) != score.person(
        take("libri_dev-other", "8")
    )
    c = {k: [] for k in score.CLASSES}
    c["vctk_mic1"] = [take("vctk_mic1", "p1"), take("vctk_mic1", "p2")]
    c["vctk_mic2"] = [take("vctk_mic2", "p1")]
    c["cv"] = [
        take("cv", "p1")
    ]  # another corpus: a different person with the same id string
    assert len({score.person(r) for k in score.CLASSES for r in c[k]}) == 3
