"""Synthetic check of bench/mapheard/map_heard.py: the scorer matches the app's parity fixture, each voice is scored by a refit that
did not see its fold, locked-fold and Common Voice rows are never scored, and missing cues, the position and the one-take range
follow the rules.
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
import gen_heard_fixture as G  # noqa: E402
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
    p, band, less, _ = H.score(fit, thr, values, np.array([c["v_ln_s"] for c in cases]))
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
            "f0g_median_hz": float(100 * 2 ** (x[0] / 12)) if rng else 100.0,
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
        (d / "data" / "cues" / ("%s.speakers.v3.jsonl" % corpus)).write_text(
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
        r = v["oof"]
        assert (r["lo"] is None) == (r["at"] is None) == r["less"]
        assert r["less"] or r["lo"] <= r["q1"] <= r["q3"] <= r["hi"]
    out = H.voice_file(voices, "hash")
    assert out["inputs"] == "hash"
    assert out["n"] == len(out["key"]) == len(out["at"]) == len(out["lo"]) == 150
    assert "band" not in out
    for v, at, lo in zip(voices, out["at"], out["lo"]):
        assert at == H.rounded(v["oof"]["at"]) and lo == H.rounded(v["oof"]["lo"])
    assert not any(k.startswith("commonvoice") for k in out["key"])
    assert "without bench/real list speakers" in H.report(voices)


def test_common_voice_needs_the_private_table():
    """The public table cannot be joined to the split file, so it is never used in place of the private one."""
    tree = make_tree()
    paths = H.data.Paths(repo=str(tree))
    private = tree / "data" / "cues" / "commonvoice.speakers.v3.jsonl"
    moved = private.rename(tree / "elsewhere.jsonl")
    (private.parent / "commonvoice.speakers.v3.public.jsonl").write_text(
        moved.read_text()
    )
    try:
        H.load_dev(paths)
    except FileNotFoundError:
        pass
    else:
        raise AssertionError("read the public table")
    rows = H.load_dev(paths, cv_table=moved)
    assert sum(r["corpus"] == "commonvoice" for r in rows) == 50


def test_missing_cues():
    r = row("vctk", "p", "F", np.zeros(7), True)
    values, v = H.user_cues(r)
    assert np.isfinite(values).all() and v > 0
    r["cues"]["f0g_uncensored_frames"] = 199  # under 2 s of voicing
    r["cues"]["scale_ci95"] = None  # no interval: ln s missing, nothing borrowed
    r["_blanks"] = {"s_peak_hz_median"}
    values, v = H.user_cues(r)
    assert (
        np.isnan(values[[0, 1, 2, 3, 5]]).all()
        and np.isfinite(values[[4, 6]]).all()
        and v == 0
    )
    fit, thr = H.shipped_model(MODEL_JSON)
    assert H.score(fit, thr, values[None], np.array([v]))[1][0] == -1  # under 3 cues


def test_position_is_the_share_of_a_typical_voice():
    """-1 and 1 are a typical voice of each class: the mean log-likelihood ratio of draws from that class, with the same cues."""
    fit, thr = H.shipped_model(MODEL_JSON)
    rng = np.random.default_rng(3)
    for drop in ([], [0, 1, 2, 3]):
        v = 2e-4
        mask = np.full(7, 1.0)
        mask[drop] = math.nan
        typical = H.typical_llr(fit, fit.center * mask, v)
        for k, sign, t in ((H.F, 1, typical[0]), (H.M, -1, typical[1])):
            cov = fit.sigma[k] + np.diag(fit.tau2 * fit.effect_mask)
            cov[3, 3] += v / fit.scale[3] ** 2
            x = rng.multivariate_normal(fit.mu[k], cov, 200_000)
            values = (fit.center + x * fit.scale) * mask
            llr = H.score(fit, thr, values, np.full(len(x), v))[3]
            assert abs(llr.mean() / t - sign) < 0.02, (drop, k, llr.mean(), t)
    assert H.position(np.array([2.0, -3.0, 0.0]), (4.0, 6.0)).tolist() == [0.5, -0.5, 0]


def test_one_take_range():
    fit, thr = H.shipped_model(MODEL_JSON)
    values, v = fit.center.copy(), 0.0
    llr = H.score(fit, thr, values[None], np.array([v]))[3][0]
    at = H.position(llr, H.typical_llr(fit, values, v))
    span = H.one_take_range(fit, thr, values, v, np.zeros((20, 7)))
    assert np.allclose(span, at, atol=1e-9)
    lo, hi, q1, q3 = H.one_take_range(
        fit, thr, values, v, H.take_noise(np.eye(7), fit.scale, 1)[0]
    )
    assert lo < at < hi and lo < q1 < q3 < hi
    noise = H.take_noise(np.eye(7), fit.scale, 1, draws=20000)[0]
    assert np.allclose(noise.std(0), fit.scale, rtol=0.03)  # Sigma_e is in z units
    assert H.one_take_range(fit, thr, values + 1e3, v, noise[:50]) is None


def test_app_range_fixture_matches():
    """The values the app's tests expect are still the reference's, on the app's draws."""
    fit, thr = H.shipped_model(MODEL_JSON)
    fx = json.loads(
        (REPO / "app" / "src" / "lib" / "heard_range.fixture.json").read_text()
    )
    sigma = json.loads((REPO / "bench" / "map_dimensions_frozen.json").read_text())[
        "sigma_e"
    ]
    z = G.app_normals(G.APP_SEED, G.DRAWS * len(fit.cues)).reshape(G.DRAWS, -1)
    noise = z @ np.linalg.cholesky(sigma).T * fit.scale
    for i, c in enumerate(fx["cases"]):
        values = np.array(
            [math.nan if c["values"][q] is None else c["values"][q] for q in fit.cues]
        )
        llr = H.score(fit, thr, values[None], np.array([c["v_ln_s"]]))[3][0]
        at = H.position(llr, H.typical_llr(fit, values, c["v_ln_s"]))
        assert abs(at - c["at"]) < 1e-6, i
        lo, hi, *_ = H.one_take_range(fit, thr, values, c["v_ln_s"], noise)
        assert max(abs(lo - c["lo"]), abs(hi - c["hi"])) < 1e-6, i


def test_committed_file_is_the_map_voices():
    """data/reference/heard.json lists the map's voices in order and was computed from their present values."""
    voices = H.build.map_voices(list(H.build.dev_rows()))
    heard = H.build.heard_of(
        voices
    )  # stops when the voices, their values or the model have changed
    assert all(len(heard[k]) == len(voices) for k in H.build.HEARD_COLUMNS)
    # the loader's rows and build.py's are the same voices
    loaded = H.build.map_voices(H.load_dev(H.data.Paths(), corpora=H.MAP_CORPORA))
    assert [(r["corpus"], str(r["speaker"])) for r in loaded] == [
        (r["corpus"], str(r["speaker"])) for r in voices
    ]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
