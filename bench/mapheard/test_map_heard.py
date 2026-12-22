"""Synthetic check of bench/mapheard/map_heard.py: the scorer matches the app's parity fixture, each voice is scored by a refit that
did not see its fold, locked-fold and Common Voice rows are never scored, and missing cues and the one-take range follow the rules.
Also checks that the committed per-voice file lists the map's voices in order and that the app's range fixture still holds. Run: python3 bench/mapheard/test_map_heard.py"""

import json
import math
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
import map_heard as H  # noqa: E402

CFG = json.loads((REPO / "bench" / "m3" / "config.json").read_text())
MODEL_JSON = REPO / "bench" / "m3" / "m3_model.json"
CENTER = np.array([15.0, 20.0, 3.0, 0.0, 1.0, 8.7, 0.4])
STEP = np.array([4.0, 4.0, 0.7, 0.08, 0.05, 0.15, 0.05])


def test_scorer_matches_app_fixture():
    model = json.loads(MODEL_JSON.read_text())
    fit, thr = H.shipped_model(MODEL_JSON)
    cases = json.loads(
        (REPO / "app" / "src" / "lib" / "m3_parity.fixture.json").read_text()
    )["cases"]
    values = np.array(
        [
            [
                math.nan if c["values"][q] is None else c["values"][q]
                for q in model["cues"]
            ]
            for c in cases
        ]
    )
    p, band, less = H.score(fit, thr, values, np.array([c["v_ln_s"] for c in cases]))
    compared = 0
    for i, c in enumerate(cases):
        if band[i] < 0:
            continue
        compared += 1
        assert abs(p[i] - c["p_true"]) < 1e-6, i
        assert bool(less[i]) == c["less_certain"], i
        assert band[i] == sum(c["p_true"] >= q for q in H.BANDS), i
    assert compared > 100


def row(corpus, speaker, sex, z, rng, frames=3000):
    x = CENTER + STEP * z
    s = math.exp(x[3])
    return {
        "corpus": corpus,
        "speaker": speaker,
        "status": "ok",
        "meta": {"sex": sex},
        "quality": {},
        "cues": {
            "f0g_uncensored_frames": frames,
            "f0g_median_st_re100": x[0],
            "f0g_p90_st_re100": x[1],
            "f0g_sd_st": x[2],
            "scale": s,
            "scale_ci95": [s * 0.99, s * 1.01],
            "f2_norm_median": x[4],
            "s_peak_hz_median": math.exp(x[5]),
            "vowel_dispersion": x[6],
            "f0_median_hz": float(100 * 2 ** (x[0] / 12)) if rng else 100.0,
        },
    }


def make_tree(seed=1, shift_fold0=0.0):
    """A fake repo: 5 dev folds, a locked fold and excluded speakers in LibriSpeech, VCTK and Common Voice."""
    d = Path(tempfile.mkdtemp())
    (d / "data" / "splits").mkdir(parents=True)
    (d / "data" / "cues").mkdir()
    rng = np.random.default_rng(seed)
    splits = {"m3_speakers.json": [], "m3_speakers_commonvoice.json": []}
    for corpus, n in (("librispeech", 140), ("vctk", 70), ("commonvoice", 70)):
        lines = []
        for i in range(n):
            sex = "FM"[i % 2]
            fold = ["0", "1", "2", "3", "4", "test", "excluded"][(i // 2) % 7]
            z = rng.standard_normal(7) * 0.6 + (1.0 if sex == "F" else -1.0)
            if fold == "0":
                z = z + shift_fold0
            if fold in ("test", "excluded"):
                z = z + 1000.0 * (
                    -1 if sex == "F" else 1
                )  # would wreck any fit or table that read it
                z[3] = 0.0
            spk = "%s%03d" % (corpus[0], i)
            lines.append(
                json.dumps(row(corpus, spk, sex, z, fold not in ("test", "excluded")))
            )
            key = (
                "m3_speakers_commonvoice.json"
                if corpus == "commonvoice"
                else "m3_speakers.json"
            )
            splits[key].append(
                {
                    "corpus": corpus,
                    "speaker": spk,
                    "fold": fold if not fold.isdigit() else int(fold),
                    "label": sex,
                }
            )
        suffix = ".public.jsonl" if corpus == "commonvoice" else ".jsonl"
        (d / "data" / "cues" / ("%s.speakers.v3%s" % (corpus, suffix))).write_text(
            "\n".join(lines) + "\n"
        )
    for name, speakers in splits.items():
        (d / "data" / "splits" / name).write_text(json.dumps({"speakers": speakers}))
    (d / "sigma_e.json").write_text(json.dumps({"sigma_e": (0.1 * np.eye(7)).tolist()}))
    return d


def run(tree):
    return H.run(
        H.data.Paths(repo=str(tree)),
        CFG,
        MODEL_JSON,
        tree / "sigma_e.json",
        draws=50,
        log=lambda m: None,
    )


def test_out_of_fold_and_dev_only():
    voices, refits = run(make_tree())
    moved, refits_moved = run(make_tree(shift_fold0=3.0))
    assert sorted(refits) == ["0", "1", "2", "3", "4"]
    # moving fold 0's cues leaves the model that scores fold 0 untouched, and changes the others
    assert (
        np.array_equal(refits["0"][0].mu, refits_moved["0"][0].mu)
        and refits["0"][1] == refits_moved["0"][1]
    )
    assert not np.allclose(refits["1"][0].mu, refits_moved["1"][0].mu)
    assert {v["corpus"] for v in voices} == {"librispeech", "vctk"}
    assert {v["fold"] for v in voices} == {"0", "1", "2", "3", "4"}
    assert len(voices) == 100 + 50  # 10 of every 14 are dev
    for v in voices:
        assert v["oof"]["band"] in range(5) and v["in"]["band"] in range(5)
        assert -1 <= v["oof"]["lo"] <= v["oof"]["hi"] <= 4
    out = H.voice_file(voices)
    assert out["n"] == len(out["key"]) == len(out["band"]) == len(out["lo"]) == 150
    assert not any(k.startswith("commonvoice") for k in out["key"])
    assert "without bench/real list speakers" in H.report(voices)


def test_missing_cues():
    r = row("vctk", "p", "F", np.zeros(7), True)
    values, v = H.user_cues(r, CFG)
    assert np.isfinite(values).all() and v > 0
    r["cues"]["f0g_uncensored_frames"] = 199  # under 2 s of voicing
    r["cues"]["scale_ci95"] = None  # no interval: ln s missing, nothing borrowed
    r["_blanks"] = {"s_peak_hz_median"}
    values, v = H.user_cues(r, CFG)
    assert (
        np.isnan(values[[0, 1, 2, 3, 5]]).all()
        and np.isfinite(values[[4, 6]]).all()
        and v == 0
    )
    fit, thr = H.shipped_model(MODEL_JSON)
    assert H.score(fit, thr, values[None], np.array([v]))[1][0] == -1  # under 3 cues


def test_one_take_range():
    fit, thr = H.shipped_model(MODEL_JSON)
    values, v = fit.center.copy(), 0.0
    band = H.score(fit, thr, values[None], np.array([v]))[1][0]
    assert H.one_take_range(fit, thr, values, v, np.zeros((20, 7))) == (band, band)
    lo, hi = H.one_take_range(
        fit, thr, values, v, H.take_noise(np.eye(7), fit.scale, 1)[0]
    )
    assert lo < hi
    noise = H.take_noise(np.eye(7), fit.scale, 1, draws=20000)[0]
    assert np.allclose(noise.std(0), fit.scale, rtol=0.03)  # Sigma_e is in z units


def test_app_range_fixture_matches():
    """The expected ranges the app's tests use are still the reference's (with a tenth of the draws: its cases are clear of a step)."""
    fit, thr = H.shipped_model(MODEL_JSON)
    fx = json.loads(
        (REPO / "app" / "src" / "lib" / "heard_range.fixture.json").read_text()
    )
    sigma = json.loads((REPO / "bench" / "map_dimensions_frozen.json").read_text())[
        "sigma_e"
    ]
    noise = H.take_noise(sigma, fit.scale, 1, draws=fx["draws"] // 10)[0]
    for i, c in enumerate(fx["cases"]):
        values = np.array(
            [math.nan if c["values"][q] is None else c["values"][q] for q in fit.cues]
        )
        assert H.one_take_range(fit, thr, values, c["v_ln_s"], noise) == (
            c["lo"],
            c["hi"],
        ), i


def test_committed_file_lists_the_map_voices():
    out = json.loads((REPO / "data" / "heard" / "map_heard.v1.json").read_text())
    keys = [
        "%s/%s" % (r["corpus"], r["speaker"])
        for r in H.map_voices(H.load_dev(H.data.Paths()))
    ]
    assert out["key"] == keys, (
        "data/heard/map_heard.v1.json is stale: run python3 bench/mapheard/map_heard.py"
    )
    assert all(
        len(out[k]) == out["n"] == len(keys) for k in ("band", "less", "lo", "hi")
    )


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
