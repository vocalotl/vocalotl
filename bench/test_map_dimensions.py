"""Synthetic check of bench/map_dimensions.py: missing-cue filling is calibrated, stable voices pass and noisy ones fail, embedding
neighbours favour the space that carries the voice, and confirm and locked inputs are refused. No real data."""

import argparse
import json
import math
import tempfile
from pathlib import Path

import numpy as np

import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import map_dimensions as MD  # noqa: E402
import voice_quality_compare as V  # noqa: E402

V.boot_ci.__defaults__ = (60,)  # fewer bootstrap draws in tests
V.BOOT = 60
MODEL = MD.Model(HERE / "m3" / "m3_model.json", HERE / "m3" / "frozen_params.json")


def raw_line(z, corpus, speaker, sex, rng, **extra):
    x = MODEL.center + MODEL.scale * z
    return {
        "corpus": corpus,
        "speaker": speaker,
        "status": "ok",
        "meta": {"sex": sex},
        "cues": {
            "f0g_uncensored_frames": 3000,
            "f0g_median_st_re100": x[0],
            "f0g_p90_st_re100": x[1],
            "f0g_sd_st": x[2],
            "scale": math.exp(x[3]),
            "f2_norm_median": x[4],
            "s_peak_hz_median": math.exp(x[5]),
            "vowel_dispersion": x[6],
            "f0g_creak_frac": float(rng.uniform(0, 0.1)),
            "s_cog_hz_median": math.exp(x[5]) * 0.95,
            "vowel_hull_area": float(rng.uniform(0.3, 0.6)),
        },
        "quality": {"speech_s": 50.0, "n_vowel_intervals": int(rng.integers(150, 250))},
        "dsp": {
            "weight": {
                "h1h2_star_db": float(rng.normal(5, 2)),
                "cpps_praat_vowels_db": float(rng.normal(10, 1)),
            }
        },
        **extra,
    }


def make_tree(n_cv=330, n_ref=300, noise=0.1, seed=1):
    """A fake repo: split files, reference cue tables and embeddings, and Common Voice session files."""
    rng = np.random.default_rng(seed)
    d = Path(tempfile.mkdtemp())
    (d / "data" / "splits").mkdir(parents=True)
    (d / "data" / "cues").mkdir(parents=True)
    proj = rng.normal(size=(7, 16))
    splits = {"librispeech": [], "commonvoice": []}
    emb, sessions = [], []
    for corpus, n in (("librispeech", n_ref), ("vctk", 40), ("commonvoice", n_ref)):
        lines = []
        for sex, c in (("F", 0), ("M", 1)):
            for i in range(n):
                spk = f"{corpus[:2]}{sex}{i}q"
                z = rng.multivariate_normal(MODEL.mu[c], MODEL.sigma[c])
                lines.append(
                    json.dumps(raw_line(z + MODEL.delta[corpus], corpus, spk, sex, rng))
                )
                (
                    splits["commonvoice"]
                    if corpus == "commonvoice"
                    else splits["librispeech"]
                ).append(
                    {"corpus": corpus, "speaker": spk, "fold": i % 4, "label": sex}
                )
                emb.append(
                    json.dumps(
                        {
                            "corpus": corpus,
                            "speaker": spk,
                            "n_utts": 20,
                            "embedding": list(
                                np.append(np.tanh(z @ proj), rng.normal(0, 0.3, 176))
                            ),
                        }
                    )
                )
        (d / "data" / "cues" / f"{corpus}.speakers.v3.jsonl").write_text(
            "\n".join(lines) + "\n"
        )
    for sex, c in (("F", 0), ("M", 1)):
        for i in range(n_cv):
            spk = f"cvs{sex}{i}q"
            splits["commonvoice"].append(
                {"corpus": "commonvoice", "speaker": spk, "fold": i % 4, "label": sex}
            )
            z = rng.multivariate_normal(MODEL.mu[c], MODEL.sigma[c])
            for s in range(3):
                zs = z + rng.normal(0, noise, 7)
                sessions.append(
                    json.dumps(
                        raw_line(
                            zs,
                            "commonvoice",
                            spk,
                            sex,
                            rng,
                            session=s,
                            complete=True,
                            n_clips_table=20 - s,
                            native_rate_min=48000,
                            native_rate_max=48000,
                        )
                    )
                )
    for name, sp in (
        ("m3_speakers.json", splits["librispeech"]),
        ("m3_speakers_commonvoice.json", splits["commonvoice"]),
    ):
        (d / "data" / "splits" / name).write_text(json.dumps({"speakers": sp}))
    (d / "emb.jsonl").write_text("\n".join(emb) + "\n")
    (d / "sessions_dev_test-0123abcd_0of1.jsonl").write_text("\n".join(sessions) + "\n")
    return d


def args(d, phase="explore", frozen=None, files=None):
    return argparse.Namespace(
        phase=phase,
        repo=str(d),
        model=str(HERE / "m3" / "m3_model.json"),
        frozen_params=str(HERE / "m3" / "frozen_params.json"),
        frozen=frozen,
        prereg=str(d / "prereg.md"),
        emb=[str(d / "emb.jsonl")],
        out=str(d / f"{phase}.md"),
        json=str(d / f"{phase}.json"),
        files=files or [str(d / "sessions_dev_test-0123abcd_0of1.jsonl")],
    )


def test_fill_is_calibrated_and_leaves_observed_cues():
    rng = np.random.default_rng(2)
    hits, n = 0, 3000
    for _ in range(n):
        c = rng.integers(0, 2)
        z = rng.multivariate_normal(MODEL.mu[c], MODEL.sigma[c])
        zb = z.copy()
        zb[MD.SPEAK_IDX] = np.nan
        m, v, _ = MODEL.fill(zb, np.zeros(7))
        assert np.allclose(m[[0, 1, 2, 3, 4, 6]], z[[0, 1, 2, 3, 4, 6]])
        hits += abs(m[MD.SPEAK_IDX] - z[MD.SPEAK_IDX]) <= 1.96 * math.sqrt(
            v[MD.SPEAK_IDX]
        )
    assert 0.93 < hits / n < 0.97
    assert (
        MODEL.fill(np.array([0.1, 0.2] + [np.nan] * 5), np.zeros(7)) is None
    )  # fewer than 3 cues: no position


def test_whitening_makes_pooled_covariance_identity():
    assert np.allclose(MODEL.W @ MODEL.sw @ MODEL.W, np.eye(7), atol=1e-9)
    assert (
        abs(np.linalg.norm(MODEL.dhat) - 1) < 1e-12
        and abs(MODEL.v2 @ MODEL.dhat) < 1e-12
    )


def test_stable_voices_pass_noisy_fail_and_embeddings_favour_model_space():
    d = make_tree(noise=0.05)
    out = MD.run(args(d))
    text = Path(d / "explore.md").read_text()
    assert (
        out["t1_spaces"]["a"]["F"]["verdict"] == "pass"
        and out["t1_spaces"]["c"]["M"]["verdict"] == "pass"
    )
    assert (
        out["t1_spaces"]["a3"]["M"]["verdict"] == "pass"
        and len(MD.coords(MODEL, np.zeros(7), "a3")) == 5
    )
    lo = out["t4"]["librispeech"]["a_minus_c"][1][0]
    assert lo > 0, out["t4"]["librispeech"]
    assert out["t3"]["n"] > 0 and 0.85 < out["t3"]["coverage_speak"] <= 1
    assert "cvsF" not in text and "liF" not in text  # no speaker id
    d2 = make_tree(noise=1.5, n_ref=120, seed=3)
    out2 = MD.run(args(d2))
    assert out2["t1_spaces"]["a"]["M"]["verdict"] == "fail"


def test_confirm_needs_amendment_and_frozen_file_and_locked_is_refused():
    d = make_tree(n_cv=80, n_ref=80)
    exp = MD.run(args(d))
    fz = d / "frozen.json"
    sess = d / "sessions_dev_test-0123abcd_0of1.jsonl"
    fz.write_text(
        json.dumps(
            {
                "sigma_e": exp["sigma_e"],
                "y": exp["y"],
                "y1_direction": exp["y1_direction"],
                "inputs_sha256": {
                    sess.name: MD.hashlib.sha256(sess.read_bytes()).hexdigest()
                },
            }
        )
    )
    (d / "prereg.md").write_text("registration without amendment\n")
    for a in (args(d, "confirm"), args(d, "confirm", frozen=str(fz))):
        try:
            MD.run(a)
            raise AssertionError("confirm ran without its preconditions")
        except SystemExit as e:
            assert "Amendment 1" in str(e)
    (d / "prereg.md").write_text("## Amendment 1\n")
    MD.run(args(d, "confirm", frozen=str(fz)))
    for name in (
        "sessions_x.locked.jsonl",
        "sessions_dev_test-0123abcd_0of1_frames.jsonl",
    ):
        (d / name).write_text(sess.read_text())
        try:
            MD.run(args(d, files=[str(d / name)]))
            raise AssertionError(f"{name} was read")
        except SystemExit as e:
            assert "refusing" in str(e)
    with open(sess, "a") as fh:
        fh.write(sess.read_text().splitlines()[0] + "\n")
    try:
        MD.run(args(d, "confirm", frozen=str(fz)))
        raise AssertionError("changed confirm inputs were read")
    except SystemExit as e:
        assert "frozen session files" in str(e)


def test_split_is_deterministic_and_20_percent():
    keys = {"F": [("commonvoice", f"s{i}") for i in range(100)]}
    a, b = MD.assign_phase(keys), MD.assign_phase(keys)
    assert a == b and sum(v == "explore" for v in a.values()) == 20


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
