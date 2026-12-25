import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../listening"))
import score as S

ITEMS = os.path.join(HERE, "../listening/items.v1.json")


def test_committed_items_are_dev_only_and_blinded_ids():
    d = json.load(open(ITEMS))
    split = {
        f"{s['corpus']}/{s['speaker']}": s["fold"]
        for s in json.load(open(os.path.join(HERE, "../../splits/m3_speakers.json")))[
            "speakers"
        ]
    }
    excl = set(json.load(open(os.path.join(HERE, "../exclusions.json")))["speakers"])
    for it in d["items"]:
        assert (
            split[it["speaker"]] not in ("test", "excluded")
            and it["speaker"] not in excl
        )
        assert it["speaker"].split("/")[0] in ("librispeech", "vctk")
    ids = [i["id"] for i in d["items"]]
    assert len(set(ids)) == len(ids)
    for it in d["items"]:
        if "repeat_of" in it:
            assert it["audio"] == it["repeat_of"] and it["id"] != it["audio"]


def test_icc_known_values():
    # identical ratings: perfect reliability
    assert S.icc([(1, 1), (2, 2), (3, 3), (-1, -1)])[0] == 1.0
    # a constant offset between occasions lowers absolute agreement (2,1) but not consistency (3,1)
    i21, i31 = S.icc([(1, 2), (2, 3), (3, 4), (-1, 0)])
    assert i31 == 1.0 and i21 < 1.0
    # hand-computed: pairs (1,2),(3,3),(5,4): row means 1.5, 3, 4.5 -> MSR 4.5; column means equal -> MSC 0; residual SS 1 on 2 df -> MSE 0.5
    # ICC(3,1) = (4.5 - 0.5) / (4.5 + 0.5) = 0.8; ICC(2,1) has the same value as MSC = MSE correction vanishes only when MSC = MSE: here (4 / 4.5+0.5+2*(0-0.5)/3)
    i21, i31 = S.icc([(1, 2), (3, 3), (5, 4)])
    assert abs(i31 - 0.8) < 1e-9
    assert abs(i21 - 4 / (4.5 + 0.5 + 2 * (0 - 0.5) / 3)) < 1e-9


def mk_items():
    its = []
    for spk, lab, groups in [
        ("librispeech/1", "F", ["control"]),
        ("librispeech/2", "M", ["control"]),
        ("librispeech/3", "F", ["cue"]),
        ("librispeech/4", "M", ["cue"]),
        ("librispeech/5", "F", ["cue"]),
        ("librispeech/6", "M", ["nolabel"]),
        ("librispeech/7", "M", ["control"]),
    ]:
        n = spk.split("/")[1]
        its.append(
            {
                "id": f"i{n}",
                "audio": f"i{n}",
                "speaker": spk,
                "label": lab,
                "groups": groups,
            }
        )
    its.append(
        {
            "id": "r3",
            "audio": "i3",
            "speaker": "librispeech/3",
            "label": "F",
            "groups": ["cue", "repeat"],
            "repeat_of": "i3",
        }
    )
    its.append(
        {
            "id": "r4",
            "audio": "i4",
            "speaker": "librispeech/4",
            "label": "M",
            "groups": ["cue", "repeat"],
            "repeat_of": "i4",
        }
    )
    its.append(
        {
            "id": "r5",
            "audio": "i5",
            "speaker": "librispeech/5",
            "label": "F",
            "groups": ["cue", "repeat"],
            "repeat_of": "i5",
        }
    )
    return {"items": its}


def rate(d):
    return {
        k: {"item": k, "rating": v, "at": "2026-12-13T10:00:00Z"} for k, v in d.items()
    }


def test_exclusion_rule():
    r = rate(
        {
            "i1": 2,  # F control, feminine: agrees
            "i2": 0,  # M control, neutral: on the midpoint
            "i7": 1,  # M control, feminine: opposite, single rating -> proposed
            "i3": -2,
            "r3": -3,  # F, masculine twice -> proposed
            "i4": 2,
            "r4": -1,  # M: one opposite, one agreeing -> not proposed
            "i5": -2,
            "r5": "unsure",  # F: second rating is can't tell -> never excludes
            "i6": "multi",  # more than one voice -> proposed
        }
    )
    out = S.score(mk_items(), r)
    p = out["proposed_exclusions"]
    assert sorted(p) == ["librispeech/3", "librispeech/6", "librispeech/7"]
    assert p["librispeech/6"]["why"] == "more than one voice"
    assert p["librispeech/3"]["why"].endswith("both ratings")
    c = out["controls"]
    assert (c["n"], c["agree"], c["opposite"], c["neutral"]) == (3, 1, 1, 1)
    assert (
        out["test_retest"]["repeated_items"] == 3
        and out["unsure"] == 1
        and out["multi"] == 1
    )


def test_single_unsure_never_excludes_and_unrated_is_ignored():
    out = S.score(mk_items(), rate({"i7": "unsure", "i1": -3}))
    assert sorted(out["proposed_exclusions"]) == ["librispeech/1"]


def test_cli_roundtrip(tmp_path):
    f = tmp_path / "r.json"
    f.write_text(
        json.dumps(
            {"ratings": [{"item": "i1", "rating": -3, "at": "2026-12-13T10:00:00Z"}]}
        )
    )
    g = tmp_path / "items.json"
    g.write_text(json.dumps(mk_items()))
    o = subprocess.run(
        [
            sys.executable,
            "-I",
            os.path.join(HERE, "../listening/score.py"),
            str(g),
            str(f),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    assert json.loads(o.stdout)["proposed_exclusions"].keys() == {"librispeech/1"}
