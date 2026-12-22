"""Synthetic check of bench/map_dimensions_2.py: reliability of k-session means matches its analytic value, averaging lifts a
noisy space over the criterion, the guards (session files, embedding hashes, amendment, scored once) hold, and no speaker id is
written. No real data."""

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import map_dimensions as MD  # noqa: E402
import map_dimensions_2 as M2  # noqa: E402
import test_map_dimensions as T1  # noqa: E402  (sets fewer bootstrap draws)
import voice_quality_compare as V  # noqa: E402

MODEL = T1.MODEL
SESS = "sessions_dev_test-0123abcd_0of1.jsonl"


def make_tree(n_cv=330, n_ref=150, noise=0.1, n_sessions=6, seed=1):
    """A fake repo as round 1's test, with n_sessions sessions per Common Voice speaker and channel fields."""
    rng = np.random.default_rng(seed)
    d = Path(tempfile.mkdtemp())
    (d / "data" / "splits").mkdir(parents=True)
    (d / "data" / "cues").mkdir(parents=True)
    proj = rng.normal(size=(7, 16))
    splits = {"librispeech": [], "commonvoice": []}
    emb, sessions = [], []
    q = lambda: {"snr_db": float(rng.normal(25, 5)), "native_rate": 48000}
    for corpus, n in (("librispeech", n_ref), ("vctk", 40), ("commonvoice", n_ref)):
        lines = []
        for sex, c in (("F", 0), ("M", 1)):
            for i in range(n):
                spk = f"{corpus[:2]}{sex}{i}q"
                z = rng.multivariate_normal(MODEL.mu[c], MODEL.sigma[c])
                line = T1.raw_line(z + MODEL.delta[corpus], corpus, spk, sex, rng)
                line["quality"].update(q())
                lines.append(json.dumps(line))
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
            for s in range(n_sessions if i % 3 else 3):  # a third of the speakers have only 3 sessions
                zs = z + rng.normal(0, noise, 7)
                sessions.append(
                    json.dumps(
                        T1.raw_line(
                            zs,
                            "commonvoice",
                            spk,
                            sex,
                            rng,
                            session=s,
                            complete=True,
                            n_clips_table=20,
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
    (d / SESS).write_text("\n".join(sessions) + "\n")
    _, _, _, v1 = M2.place_references(MODEL, str(d), [str(d / "emb.jsonl")])
    real = json.load(open(HERE / "map_dimensions_frozen.json"))
    (d / "frozen.json").write_text(
        json.dumps(
            {
                "sigma_e": real["sigma_e"],
                "y": "y1",
                "y1_direction": v1.tolist(),
                "inputs_sha256": {SESS: M2.sha(d / SESS)},
            }
        )
    )
    (d / "prereg.md").write_text("registration\n")
    return d


def args(d, phase="explore", frozen2=None, files=None, out=None):
    return argparse.Namespace(
        phase=phase,
        repo=str(d),
        model=str(HERE / "m3" / "m3_model.json"),
        frozen_params=str(HERE / "m3" / "frozen_params.json"),
        frozen=str(d / "frozen.json"),
        frozen2=frozen2,
        prereg=str(d / "prereg.md"),
        emb=[str(d / "emb.jsonl")],
        out=out or str(d / f"{phase}.md"),
        json=str(d / f"{phase}.json"),
        files=files or [str(d / SESS)],
    )


def test_reliability_of_k_session_means_matches_analytic_value():
    rng = np.random.default_rng(5)
    b, w, n = np.array([1.0, 0.5, 2.0]), np.array([1.0, 1.5, 0.5]), 6000
    for k in (1, 2, 3):
        arrs = []
        for _ in range(n):
            mu = rng.normal(0, np.sqrt(b))
            s = mu + rng.normal(0, np.sqrt(w), (2 * k, 3))
            arrs.append(np.array([s[:k].mean(0), s[k:].mean(0)]))
        expected = b.sum() / (b + w / k).sum()
        assert abs(MD.reliability(arrs) - expected) < 0.02, (
            k,
            MD.reliability(arrs),
            expected,
        )
    # primary estimator: a k-mean against one later session, R_k = b / (b + w / k)
    for k in (1, 2, 3):
        pairs = []
        for _ in range(n):
            mu = rng.normal(0, np.sqrt(b))
            s = mu + rng.normal(0, np.sqrt(w), (k + 1, 3))
            pairs.append((s[:k].mean(0), s[k]))
        expected = b.sum() / (b + w / k).sum()
        assert abs(M2.rel_kv1(pairs) - expected) < 0.03, (
            k,
            M2.rel_kv1(pairs),
            expected,
        )
    # one coordinate: ICC(1,1) of V.anova equals b / (b + w)
    g = [rng.normal(0, 1) + rng.normal(0, math.sqrt(0.5), 2) for _ in range(8000)]
    assert abs(V.anova(g)[0] - 1 / 1.5) < 0.02
    assert abs(M2.spearman_brown(0.5, 3) - 0.75) < 1e-12


def test_disjoint_sets_are_the_last_2k_in_time_order():
    s = list(range(7))
    assert M2.disjoint_sets(s, 2) == ([3, 4], [5, 6]) and M2.disjoint_sets(s, 3) == (
        [1, 2, 3],
        [4, 5, 6],
    )
    assert M2.disjoint_sets(s[:5], 3) is None
    assert M2.k_vs_1(s, 2) == ([4, 5], [6]) and M2.k_vs_1(s[:3], 3) is None


def test_shrinkage_weakens_with_k_and_reference_spaces_are_not_shrunk():
    geo = M2.Geometry(MODEL, np.eye(7) * 0.3, MODEL.dhat)
    z = MODEL.mu[1] + 1.0
    d1 = np.linalg.norm(
        geo.pos("a2s", z, 0.0, z, 0.0, 1) - geo.pos("as", z, 0.0, z, 0.0)
    )
    d3 = np.linalg.norm(
        geo.pos("a2s", z, 0.0, z, 0.0, 3) - geo.pos("as", z, 0.0, z, 0.0)
    )
    assert d3 < d1
    assert np.allclose(geo.pos("a2", z, 0.0, z, 0.0, 1, ref=True), MODEL.W @ z)
    assert (
        len(geo.pos("a3s", z, 0.0, z, 0.0)) == 4
        and len(geo.pos("as", z, 0.0, z, 0.0)) == 6
    )


def test_shrunk_space_reliability_matches_analytic_value_and_grows_with_k():
    """R_k of a shrunk space: A (k-mean) and B (one session) through the same linear map. The old code shrank B as a single session,
    which made R_k flat in k (about the one-session value)."""
    rng = np.random.default_rng(11)
    se = np.diag([0.8, 0.6, 1.0, 0.7, 0.9, 0.5, 0.8])
    geo = M2.Geometry(MODEL, se, MODEL.dhat)
    idx = list(range(7))
    m, sw = MODEL.mu[1], MODEL.sw
    L = np.linalg.cholesky(sw)
    Le = np.linalg.cholesky(se)

    class S:  # a placed session with the fields set_pos reads
        def __init__(self, z):
            self.p = self.s = argparse.Namespace(z=z, pf=0.0)

    n = 4000
    mus = m + rng.normal(size=(n, 7)) @ L.T
    prev = []
    for k in (1, 2, 3):
        pairs = []
        for mu in mus:
            ss = [S(mu + Le @ rng.normal(size=7)) for _ in range(k + 1)]
            pairs.append(M2.t1_pair(geo, "a2", (ss[:k], ss[k:]), k))
        K = sw @ np.linalg.inv(sw + se / k)
        P = MODEL.W @ K
        expected = np.trace(P @ sw @ P.T) / np.trace(P @ (sw + se / k) @ P.T)
        R = M2.rel_kv1(pairs)
        assert abs(R - expected) < 0.03, (k, R, expected)
        prev.append(R)
    assert prev[2] > prev[0] + 0.05, prev  # grows with k (the old code: flat)


def test_averaging_lifts_a_noisy_space_and_no_id_is_written():
    d = make_tree(noise=0.75)
    out = M2.run(args(d))
    text = Path(d / "explore.md").read_text()
    t1 = out["t1"]
    assert t1["as/k3/M"]["R"] > t1["as/k1/M"]["R"] + 0.1, (t1["as/k1/M"], t1["as/k3/M"])
    assert (
        t1["as/k1/M"]["n"] > t1["as/k3/M"]["n"]
    )  # speakers with 3 sessions do not count for k = 3
    assert (
        t1["a2s/k1/M"]["n"] < t1["as/k1/M"]["n"]
    )  # shrunk spaces: round-1 confirm speakers only
    assert out["t1b"]["as/k3/M"]["R"] > out["t1b"]["as/k1/M"]["R"]
    assert (
        "librispeech" in out["t4"]
        and "as_minus_c_within_condition" in out["t4"]["librispeech"]
    )
    assert "cvsF" not in text and "liF" not in text and "cvsM" not in text
    cnt = M2.run(args(d, "counts"))
    assert (
        cnt["counts"]["explore/M"]["ge6_usable"]
        < cnt["counts"]["explore/M"]["ge2_usable"]
        and "t1" not in cnt
    )


def test_confirm_marker_is_in_the_real_results_document_and_workflow_guards_reruns():
    doc = (HERE.parent / M2.RESULTS_DOC).read_text()
    assert (
        M2.CONFIRM_MARKER in doc
        and "50913511932" in doc.split(M2.CONFIRM_MARKER)[1].splitlines()[0]
    )
    wf = (HERE.parent / ".github" / "workflows" / "map-dimensions-2.yml").read_text()
    assert (
        "github.run_attempt" in wf
        and M2.CONFIRM_MARKER in wf
        and "map-dimensions-2-results.md" in wf
    )


def test_confirm_guards():
    d = make_tree(n_cv=70, n_ref=60)
    exp = M2.run(args(d))
    fz2 = d / "frozen2.json"
    fz2.write_text(json.dumps({"emb_sha256": exp["emb_sha256"]}))

    def refused(a, why):
        try:
            M2.run(a)
        except SystemExit as e:
            assert why in str(e), str(e)
            return
        raise AssertionError(f"ran: {why}")

    refused(args(d, "confirm", frozen2=str(fz2)), "Amendment 1")
    refused(args(d, "confirm"), "--frozen2")
    (d / "prereg.md").write_text("## Amendment 1\n")
    (d / "emb.jsonl").write_text((d / "emb.jsonl").read_text() + "\n")
    refused(args(d, "confirm", frozen2=str(fz2)), "embedding")
    (d / "emb.jsonl").write_text((d / "emb.jsonl").read_text()[:-1])
    (d / "docs" / "research").mkdir(parents=True)
    (d / M2.RESULTS_DOC).write_text("# results\n\n" + M2.CONFIRM_MARKER + " 123\n")
    refused(args(d, "confirm", frozen2=str(fz2)), "scored once")
    (d / M2.RESULTS_DOC).write_text("# results\n\n## Explore\n")
    M2.run(args(d, "confirm", frozen2=str(fz2)))
    for name in (
        "sessions_x.locked.jsonl",
        "sessions_dev_test-0123abcd_0of1_frames.jsonl",
    ):
        (d / name).write_text((d / SESS).read_text())
        refused(args(d, files=[str(d / name)]), "refusing")
    with open(d / SESS, "a") as fh:
        fh.write((d / SESS).read_text().splitlines()[0] + "\n")
    refused(
        args(d), "frozen session files"
    )  # every phase checks the round-1 session hashes


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
