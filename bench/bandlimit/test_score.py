"""Synthetic band-check lines for score.py (no corpus). python3 -I -m pytest bench/bandlimit/test_score.py -q"""

import json, os, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score  # noqa: E402


def line(group, spk, variant, after, before=("suspect", 3000)):
    f = lambda s: {"status": s[0], "value": s[1]}
    return {
        "id": f"{group}{spk}",
        "group": group,
        "speaker": f"{spk}",
        "variant": variant,
        "rate": 16000,
        "before": f(before),
        "after": f(after),
    }


def run(rows):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "in.jsonl")
        open(p, "w").write("\n".join(json.dumps(r) for r in rows) + "\n")
        sys.argv = ["score.py", os.path.join(d, "o.md"), os.path.join(d, "o.json"), p]
        score.main()
        return json.load(open(os.path.join(d, "o.json")))


def good(group, n=40):
    rows = []
    for i in range(n):
        rows.append(line(group, i, "clean16", ("pass", None)))
        rows.append(line(group, i, "tel16", ("suspect", 3000)))
        rows.append(line(group, i, "lp4_16", ("suspect", 3500)))
        rows.append(line(group, i, "lp5_16", ("suspect", 5000)))
        rows.append(line(group, i, "lp7_48", ("suspect", 7000)))
        rows.append(
            line(group, i, "link16_48", ("suspect", 8000))
        )  # reported, no criterion
    return rows


def test_outcomes():
    assert score.outcome({"status": "suspect", "value": 4500}, "excluded")
    assert not score.outcome({"status": "suspect", "value": 5000}, "excluded")
    assert score.outcome({"status": "suspect", "value": 5000}, "note")
    assert not score.outcome({"status": "suspect", "value": 8000}, "note")
    assert not score.outcome({"status": "inconclusive", "value": 3000}, "flagged")


def test_pass_and_each_way_to_fail():
    assert run(good("vctk_mic1") + good("cv"))["pass"]
    # 3 of 40 clean takes flagged (7.5% > 5%)
    rows = good("vctk_mic1")
    for r in [r for r in rows if r["variant"] == "clean16"][:3]:
        r["after"] = {"status": "suspect", "value": 3000}
    assert not run(rows)["pass"]
    # 3 of 40 telephone takes not under 5 kHz
    rows = good("cv")
    for r in [r for r in rows if r["variant"] == "tel16"][:3]:
        r["after"] = {"status": "pass", "value": None}
    assert not run(rows)["pass"]
    # 7 kHz low-pass judged an exclusion instead of the note
    rows = good("cv")
    for r in [r for r in rows if r["variant"] == "lp7_48"][:3]:
        r["after"] = {"status": "suspect", "value": 3000}
    assert not run(rows)["pass"]


def test_versions_where_the_check_did_not_run_are_left_out_and_small_classes_are_not_scored():
    rows = good("libri_dev-clean")
    rows += [
        line("libri_dev-clean", 100 + i, "lp4_16", ("none", None)) for i in range(10)
    ]
    rows += [
        line("libri_dev-other", i, "clean16", ("suspect", 3000)) for i in range(19)
    ]  # under 20: reported, not scored
    res = run(rows)
    assert res["pass"]
    assert (
        res["cells"]["lp4_16|libri_dev-clean"]["n"] == 50
        and res["cells"]["lp4_16|libri_dev-clean"]["n_ran"] == 40
    )
