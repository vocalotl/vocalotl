"""Tests of the device-study helpers on synthetic signals (no corpus audio). Run: python3 -I -m pytest bench/vq_device"""

import importlib.util, json, math, os, subprocess, tempfile, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def mod(name):
    spec = importlib.util.spec_from_file_location(
        name, os.path.join(HERE, name + ".py")
    )
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


daps = mod("daps_takes")
sim = mod("sim")


def test_lag_recovers_a_known_delay():
    rng = np.random.default_rng(1)
    fs = daps.FS
    ref = rng.standard_normal(fs * 45) * np.repeat(rng.random(45 * 10) > 0.5, fs // 10)
    for lag_samples in (0, 1234, -777):
        dev = np.roll(ref, lag_samples) * 0.3 + 0.001 * rng.standard_normal(len(ref))
        assert abs(daps.lag_of(ref, dev) - lag_samples / fs) < 1.5 / fs


def tone(path, f, secs=1.0, fs=16000):
    t = np.arange(int(secs * fs)) / fs
    y = (0.3 * np.sin(2 * np.pi * f * t) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(fs)
        w.writeframes(y.tobytes())


def rms_db(path):
    with wave.open(path) as w:
        y = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(float)
    y = y[len(y) // 4 : -len(y) // 4]
    return 20 * np.log10(np.sqrt((y**2).mean()) + 1e-9)


def test_highpass_attenuates_low_tones_and_mp3_keeps_level():
    with tempfile.TemporaryDirectory() as d:
        for f in (60, 1000):
            src = os.path.join(d, f"t{f}.wav")
            tone(src, f)
            base = rms_db(src)
            out = os.path.join(d, f"hp{f}.wav")
            sim.render(src, out, "hp200")
            loss = base - rms_db(out)
            assert (loss > 15) if f == 60 else (loss < 0.5)
            mp3 = os.path.join(d, f"mp3{f}.wav")
            sim.render(src, mp3, "mp3_64k")
            assert abs(base - rms_db(mp3)) < 1.0


measures = mod("measures")
channel = mod("channel")
cv_icc = mod("cv_icc")


def wline(status="ok", **weight):
    return {"kind": "speaker", "status": status, "dsp": {"weight": weight}}


def test_usable_rules_follow_the_app_limits():
    n = measures.MIN_WEIGHT_FRAMES
    assert (
        measures.reading(wline(h1h2_star_db=3.0, n_frames_corrected=n - 1), "h12")
        is None
    )
    assert measures.reading(wline(h1h2_star_db=3.0, n_frames_corrected=n), "h12") == 3.0
    assert measures.reading(wline(h2h4_star_db=1.0, n_frames_h2h4_star=n), "h24") == 1.0
    assert (
        measures.reading(wline(h1a3_star_db=9.0, n_frames_h1a3_star=n - 1), "h13")
        is None
    )
    c = measures.MIN_CPPS_FRAMES
    assert (
        measures.reading(
            wline(cpps_praat_vowels_db=12.0, cpps_praat_vowels_frames=c - 1), "cpps"
        )
        is None
    )
    assert (
        measures.reading(
            wline(cpps_praat_vowels_db=12.0, cpps_praat_vowels_frames=c), "cpps"
        )
        == 12.0
    )
    assert (
        measures.reading(wline("failed", h1h2_star_db=3.0, n_frames_corrected=n), "h12")
        is None
    )
    frames = [{"token": 0, "f0": 120.0, "h1h2_star": 1.0}] * (n - 1)
    assert measures.reading(wline(frames=frames), "h12_tm") is None
    assert (
        measures.reading(
            wline(frames=frames + [{"token": 0, "f0": 0, "h1h2_star": 1.0}]), "h12_tm"
        )
        is None
    )  # unvoiced frame
    assert (
        measures.reading(
            wline(frames=frames + [{"token": 1, "f0": 120.0, "h1h2_star": 1.0}]),
            "h12_tm",
        )
        == 1.0
    )


def test_token_mean_counts_each_token_once():
    n = measures.MIN_WEIGHT_FRAMES
    frames = [{"token": 0, "f0": 120.0, "h1h2_star": 0.0}] * (n - 1) + [
        {"token": 1, "f0": 120.0, "h1h2_star": 10.0}
    ]
    assert abs(measures.reading(wline(frames=frames), "h12_tm") - 5.0) < 1e-12
    frames = [
        {"token": t, "f0": 120.0, "h1h2_star": y}
        for t in range(3)
        for y in (t, t, 100.0 * t, -50.0)
    ] * 20
    # per-token medians (of t, t, 100t, -50): t; mean over tokens 0, 1, 2 = 1
    assert abs(measures.reading(wline(frames=frames), "h12_tm") - 1.0) < 1e-12


def test_lf_fit_recovers_a_highpass_and_keeps_none_when_there_is_none():
    rng = np.random.default_rng(2)
    f0 = rng.uniform(80, 220, 400)
    cut = [
        (
            f,
            5.0
            - (measures.atten(f, 150) - measures.atten(2 * f, 150))
            + 0.05 * rng.standard_normal(),
        )
        for f in f0
    ]
    theta, fc = measures.lf_fit(cut)
    assert fc == 150 and abs(theta - 5.0) < 0.1
    flat = [(f, 5.0 + 0.5 * rng.standard_normal()) for f in f0]
    theta, fc = measures.lf_fit(flat)
    assert fc == 0 and abs(theta - 5.0) < 0.1


def test_icc_of_a_mean_of_k_matches_the_analytic_value():
    groups = [[0.0, 2.0], [4.0, 6.0]]  # MSB 16, MSW 2, k0 2: sb^2 = 7, sw^2 = 2
    assert abs(cv_icc.icc_k(groups, 1) - 7 / 9) < 1e-12
    assert abs(cv_icc.icc_k(groups, 3) - 7 / (7 + 2 / 3)) < 1e-12
    rng = np.random.default_rng(3)
    groups = [
        list(2.0 * rng.standard_normal() + 3.0 * rng.standard_normal(3))
        for _ in range(4000)
    ]
    i1 = cv_icc.icc_k(groups, 1)
    assert abs(cv_icc.icc_k(groups, 3) - 3 * i1 / (1 + 2 * i1)) < 1e-9  # Spearman-Brown
    assert abs(cv_icc.icc_k(groups, 3) - 4 / (4 + 9 / 3)) < 0.03


def test_channel_table_reports_shift_spread_and_usable_takes():
    rng = np.random.default_rng(4)
    rows, shift = [], {"F": -1.0, "M": -4.0}
    for i in range(40):
        sex = "F" if i < 20 else "M"
        v = rng.normal(0, 2.0)
        s = shift[sex] + rng.normal(0, 0.5)
        for cond, val, nfr in (
            ("clean", v, 300),
            ("hp", v + s, 300 if i % 10 else 10),
            ("tilt", v + 0.2, 300),
        ):
            rows.append(
                {
                    "kind": "speaker",
                    "speaker": f"t{i}~{cond}",
                    "status": "ok",
                    "meta": {"sex": sex},
                    "dsp": {"weight": {"h1h2_star_db": val, "n_frames_corrected": nfr}},
                }
            )
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "c.jsonl")
        with open(p, "w") as f:
            f.writelines(json.dumps(r) + "\n" for r in rows)
        res = channel.table([p], "clean", ["h12"], devices=["clean", "tilt"])
    by = {(r["sex"], r["cond"]): r for r in res["h12"]}
    assert (
        by[("F", "hp")]["n"] == 18 and by[("M", "hp")]["n"] == 18
    )  # takes 0 and 10 (F), 20 and 30 (M) not usable
    assert (
        abs(by[("F", "hp")]["mean"] + 1.0) < 0.4
        and abs(by[("M", "hp")]["mean"] + 4.0) < 0.4
    )
    assert 0.3 < by[("M", "hp")]["sd"] < 0.8
    assert (
        abs(by[("F", "tilt")]["mean"] - 0.2) < 1e-9 and by[("F", "tilt")]["sd"] < 1e-9
    )
    assert (
        abs(
            by[("F", "hp")]["ratio"]
            - by[("F", "hp")]["sd"] / by[("F", "hp")]["between_sd"]
        )
        < 1e-12
    )
    dev = {r["sex"]: r for r in res["h12:devices"]}
    assert dev["F"]["n"] == 20 and abs(dev["F"]["rms_sd"] - 0.2 / math.sqrt(2)) < 1e-9


def touch(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").close()


def test_daps_version_files_skip_segmented_sentences_and_refuse_duplicates():
    with tempfile.TemporaryDirectory() as d:
        root, seg = os.path.join(d, "daps"), os.path.join(d, "daps", "daps-segmented")
        for rel in (
            "clean/f1_script1_clean.wav",
            "ipad_balcony1/f1_script1_ipad_balcony1.wav",
            "clean/m2_script1_clean.wav",
            "clean/._m2_script1_clean.wav",
            "clean/f1_script2_clean.wav",
        ):
            touch(os.path.join(root, rel))
        # Segmented DAPS unpacked inside the DAPS folder: sentence files and a same-named full "clean" file
        touch(
            os.path.join(
                seg, "f1_script1_clean-sentences", "f1_script1_clean-00001.wav"
            )
        )
        touch(os.path.join(seg, "f1_script1_clean.wav"))
        by = daps.version_files(root, seg)
        assert by == {
            "f1": {
                "clean": os.path.join(root, "clean", "f1_script1_clean.wav"),
                "ipad_balcony1": os.path.join(
                    root, "ipad_balcony1", "f1_script1_ipad_balcony1.wav"
                ),
            },
            "m2": {"clean": os.path.join(root, "clean", "m2_script1_clean.wav")},
        }
        touch(os.path.join(root, "other", "f1_script1_clean.wav"))
        try:
            daps.version_files(root, seg)
        except ValueError as e:
            assert "two files for f1 clean" in str(e)
        else:
            raise AssertionError("a duplicate version file was accepted")
