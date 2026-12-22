"""Audio of the exploratory study of unsmoothed live resonance (docs/research/live-resonance-raw.md). Explore speakers and synthetic sounds only.
    python3 -I bench/livevowel/raw_prep.py extra ARM WORK [--opus]
        WORK: rt_prep.py output of explore speakers. Adds units over the utterances that have WORLD copies: `<id>~same` (the recordings),
        `<id>~step` (the first half as recorded, the second half with the resonance raised 10 %), `<id>~noise20`, `<id>~noise10` (pink
        noise), and with --opus `<id>~opus` (16 kbit/s, 200 to 7000 Hz: a call).
    python3 -I bench/livevowel/raw_prep.py held WORK SHARD/N
        explore speakers of bench/held/speakers.json (Saarbruecken Voice Database, CC BY 4.0): held a, i, u as units `<id>~a_n` and so on,
        and WORLD copies: `_long` (5 times as long), `_up` (resonance +10 %), `_glide` (long, pitch rising by half, resonance kept), `_hum` (everything above
        400 Hz cut away, a rough stand-in for humming), and `_talk` (the long hold after four sentences of the same person).
    python3 -I bench/livevowel/raw_prep.py synth WORK
        sounds without speech, 20 s each, as units `synth~<name>`.
Writes or extends WORK/manifest.tsv. Prints counts only."""

import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FS = 16000
SYNTH_S = 20.0
ARPA = str.maketrans({"a": "AA", "i": "IY", "u": "UW"})


def pink(n, rng):
    import numpy as np

    f = np.fft.rfftfreq(n, 1 / FS)
    s = np.fft.rfft(rng.standard_normal(n))
    s[1:] /= np.sqrt(f[1:] / f[1])
    s[f < 50] = 0
    x = np.fft.irfft(s, n)
    return x / np.sqrt(np.mean(x**2))


def level(x):
    """RMS of the louder half of the 20 ms frames: the level of speech, not of its pauses."""
    import numpy as np

    k = FS // 50
    e = np.sort(np.mean(x[: len(x) // k * k].reshape(-1, k) ** 2, axis=1))
    return float(np.sqrt(e[len(e) // 2 :].mean()))


def step_rows(same, warped):
    """The first half of `same`, then the second half of `warped`: rows in utterance order."""
    h = len(same) // 2
    return same[:h] + warped[h:]


def extra(arm, work, opus):
    import numpy as np, soundfile as sf

    path = os.path.join(work, "manifest.tsv")
    rows = [
        l.rstrip("\n").split("\t") for l in open(path, encoding="utf-8") if l.strip()
    ]
    base = {(r[1], r[2]): r for r in rows if "~" not in r[1]}
    warped = {}
    for r in rows:
        if r[1].endswith("~warp1.10"):
            warped.setdefault(r[1].split("~")[0], []).append(r)
    add = []
    for s, ws in sorted(warped.items()):
        same = [base[(s, w[2])] for w in ws]
        put = lambda var, rs: add.extend([r[0], f"{s}~{var}", *r[2:]] for r in rs)
        put("same", same)
        put("step", step_rows(same, ws))
        for r in same:
            x, _ = sf.read(os.path.join(work, r[3]), dtype="float64")
            rng = np.random.default_rng(int(r[2]) + 1)
            for db in (20, 10):
                rel = f"wav/{s}~noise{db}_{r[2]}.wav"
                y = x + pink(len(x), rng) * level(x) * 10 ** (-db / 20)
                sf.write(
                    os.path.join(work, rel), np.clip(y, -1, 1), FS, subtype="PCM_16"
                )
                put(f"noise{db}", [[*r[:3], rel, *r[4:]]])
            if opus:
                rel = f"wav/{s}~opus_{r[2]}.wav"
                ff = ["ffmpeg", "-v", "error", "-y"]
                tmp = os.path.join(work, "call.ogg")
                subprocess.run(
                    [
                        *ff,
                        "-i",
                        os.path.join(work, r[3]),
                        "-af",
                        "highpass=f=200,lowpass=f=7000",
                        "-c:a",
                        "libopus",
                        "-b:a",
                        "16k",
                        "-application",
                        "voip",
                        tmp,
                    ],
                    check=True,
                )
                subprocess.run(
                    [
                        *ff,
                        "-i",
                        tmp,
                        "-ar",
                        str(FS),
                        "-ac",
                        "1",
                        os.path.join(work, rel),
                    ],
                    check=True,
                )
                put("opus", [[*r[:3], rel, *r[4:]]])
    add.sort(key=lambda r: r[1])
    with open(path, "a", encoding="utf-8") as f:
        f.writelines("\t".join(r) + "\n" for r in add)
    print(json.dumps({"arm": arm, "speakers": len(warped), "rows_added": len(add)}))


def stretched(x, k=1, f0_to=1.0, warp=1.0):
    """WORLD copy, `k` times as long, pitch moving evenly to `f0_to` times itself, envelope scaled by `warp`."""
    import numpy as np, pyworld as pw

    f0, t = pw.dio(x, FS, f0_floor=60, f0_ceil=1000)
    f0 = pw.stonemask(x, f0, t, FS)
    sp, ap = pw.cheaptrick(x, f0, t, FS), pw.d4c(x, f0, t, FS)
    i = np.arange(len(f0) * k) // k
    ramp = np.exp(np.linspace(0, np.log(f0_to), len(i)))
    fr = np.arange(sp.shape[1]) / (sp.shape[1] - 1) * FS / 2
    spw = np.array([np.interp(fr / warp, fr, row) for row in sp]) if warp != 1 else sp
    # np.repeat keeps every analysed frame: the drift of the hold is the speaker's own, slowed down
    return pw.synthesize(
        f0[i] * ramp, np.ascontiguousarray(spw[i]), np.ascontiguousarray(ap[i]), FS
    )


def closed(x):
    from scipy.signal import butter, sosfilt

    y = sosfilt(butter(4, 400, "lowpass", fs=FS, output="sos"), x)
    return y * (abs(x).max() / max(abs(y).max(), 1e-9)) * 0.7


def held(work, shard):
    from math import gcd

    import numpy as np, soundfile as sf
    from scipy.signal import resample_poly

    sys.path.insert(0, os.path.join(HERE, "../held"))
    import svd

    d = json.load(open(os.path.join(HERE, "../held/speakers.json")))
    k, n = map(int, shard.split("/"))
    listed = sorted(s for sx in ("F", "M") for s in d["explore"][sx])
    os.makedirs(os.path.join(work, "wav"), exist_ok=True)
    z, rows = svd.open_zip(), []

    def read(name):
        rate, raw = svd.nsp(z.read(name))
        x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
        g = gcd(rate, FS)
        return resample_poly(x, FS // g, rate // g)

    for s in listed[k::n]:
        sess = d["session"][s]
        say = f"wav/{s}_phrase.wav"
        phrase = f"{sess}/sentences/{sess}-phrase.nsp"
        talks = phrase in z.namelist()  # a few sessions have none
        if talks:
            x = np.clip(read(phrase), -1, 1)
            sf.write(os.path.join(work, say), x, FS, subtype="PCM_16")
        for p in ("a_n", "i_n", "u_n"):
            x = read(f"{sess}/vowels/{sess}-{p}.nsp")
            outs = {
                "": x,
                "_long": stretched(x, 5),
                "_up": stretched(x, 1, 1.0, 1.10),
                "_glide": stretched(x, 5, 1.5),
                "_hum": closed(x),
            }
            if talks:
                outs["_talk"] = outs["_long"]
            for v, y in outs.items():
                rel = f"wav/{s}~{p}{v}.wav"
                sf.write(
                    os.path.join(work, rel), np.clip(y, -1, 1), FS, subtype="PCM_16"
                )
                row = lambda utt, w, text, u=f"{s}~{p}{v}": rows.append(
                    ("svd", u, utt, w, text, f"sex={d['sex'][s]}")
                )
                if v == "_talk":
                    for i in range(4):
                        row(f"{i:02d}", say, "-")
                row("09", rel, "=" + p[0].translate(ARPA))
    write(work, rows)


def buzz(f0, formants, n):
    """A pulse train at `f0` Hz (array) through resonances (Hz, bandwidth)."""
    import numpy as np
    from scipy.signal import lfilter

    ph = np.cumsum(f0) / FS
    x = np.diff(np.floor(ph), prepend=0)
    x = lfilter([1.0], [1.0, -0.96], x)
    for f, b in formants:
        r = np.exp(-np.pi * b / FS)
        x = lfilter([1 - r], [1, -2 * r * np.cos(2 * np.pi * f / FS), r * r], x)
    return x / np.sqrt(np.mean(x**2))


def synth_sounds():
    import numpy as np
    from scipy.signal import butter, sosfilt

    rng = np.random.default_rng(20261222)
    n = int(SYNTH_S * FS)
    t = np.arange(n) / FS
    # breaths: 0.8 s of noise at 300 to 6000 Hz every 2.5 s, over a quiet room
    puff = np.clip(np.sin(np.pi * ((t % 2.5) / 0.8)), 0, None) * (t % 2.5 < 0.8)
    air = sosfilt(
        butter(4, [300, 6000], "bandpass", fs=FS, output="sos"), rng.standard_normal(n)
    )
    clicks = np.zeros(n)
    for c in np.cumsum(rng.uniform(0.08, 0.4, 80)):
        i = int(c * FS)
        if i + 400 < n:
            clicks[i : i + 400] += rng.standard_normal(400) * np.exp(
                -np.arange(400) / 60
            )
    f = 150 * (1 + 0.01 * np.sin(2 * np.pi * 0.4 * t))
    out = {
        "silence": 1e-4 * rng.standard_normal(n),
        "white": 0.05 * rng.standard_normal(n),
        "pink": 0.05 * pink(n, rng),
        "mains_hum": 0.03
        * sum(np.sin(2 * np.pi * 60 * h * t) / h for h in (1, 2, 3, 4))
        + 1e-3 * rng.standard_normal(n),
        "breaths": 0.05 * air * puff + 3e-4 * rng.standard_normal(n),
        "typing": 0.3 * clicks + 3e-4 * rng.standard_normal(n),
        "whistle": 0.1
        * np.sin(2 * np.pi * np.cumsum(1200 + 200 * np.sin(2 * np.pi * 0.3 * t)) / FS)
        + 3e-4 * rng.standard_normal(n),
    }
    # humming with closed lips: a nasal murmur, low first resonance and wide, weak upper ones
    for name, k in (("hum_low", 0.75), ("hum_high", 1.4)):
        out[name] = 0.05 * buzz(f * k, [(260, 60), (1050, 250), (2300, 300)], n) * (
            t % 4 < 3.4
        ) + 3e-4 * rng.standard_normal(n)
    # controls: the same source through an open vowel must give dots
    for name, fm in (
        ("vowel_ah", [(750, 80), (1250, 100), (2600, 150)]),
        ("vowel_ee", [(310, 60), (2300, 120), (3000, 180)]),
    ):
        out[name] = 0.05 * buzz(f, [*fm, (3700, 250)], n) * (
            t % 4 < 3.4
        ) + 3e-4 * rng.standard_normal(n)
    return out


def synth(work):
    import numpy as np, soundfile as sf

    os.makedirs(os.path.join(work, "wav"), exist_ok=True)
    rows = []
    for name, x in synth_sounds().items():
        rel = f"wav/synth~{name}.wav"
        sf.write(os.path.join(work, rel), np.clip(x, -1, 1), FS, subtype="PCM_16")
        rows.append(("synth", f"synth~{name}", "00", rel, "-", "sex=?"))
    write(work, rows)


def write(work, rows):
    with open(os.path.join(work, "manifest.tsv"), "w", encoding="utf-8") as f:
        f.writelines("\t".join(r) + "\n" for r in rows)
    print(json.dumps({"units": len(rows)}))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "extra":
        extra(a[1], a[2], "--opus" in a)
    elif a[0] == "held":
        held(a[1], a[2])
    elif a[0] == "synth":
        synth(a[1])
    else:
        raise SystemExit("mode: extra, held or synth")
