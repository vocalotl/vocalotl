"""Tests of the device-study helpers on synthetic signals (no corpus audio). Run: python3 -I -m pytest bench/vq_device"""

import importlib.util, os, subprocess, tempfile, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def mod(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, name + ".py"))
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
    y = y[len(y) // 4: -len(y) // 4]
    return 20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-9)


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
