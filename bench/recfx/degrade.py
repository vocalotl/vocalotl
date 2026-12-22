"""Simulated recording problems on clean takes (docs/research/prereg-recording-problems.md). All processing at 16 kHz, the
rate the app analyses at (crates/pipeline resamples every input to 16 kHz; a band edge above 8 kHz cannot reach the measures).

    python3 -I degrade.py OUT [--only COND,COND] [--deep-filter PATH]

Reads OUT/clean/*.npy and OUT/takes.json, writes OUT/wav/<cond>/<id>.wav (32-bit float) and OUT/manifest.tsv (vocalotl-cues
format; speaker = <id>, utt = <cond>, one utterance per take, the take's whole text), plus OUT/conditions.json (measured
properties of every degraded take: added-noise SNR, clipped share, share of digital-silence frames, level).
Every random draw is seeded by sha256 of the condition and the take id."""

import hashlib, json, os, subprocess, sys, tempfile, wave

import numpy as np
from scipy import signal

FS = 16000
FR = 320  # 20 ms frames


def rng_for(*k):
    return np.random.default_rng(
        int(hashlib.sha256(":".join(k).encode()).hexdigest()[:12], 16)
    )


def frame_db(x, n=FR):
    m = len(x) // n
    p = np.mean(x[: m * n].reshape(m, n).astype(np.float64) ** 2, axis=1)
    return 10 * np.log10(p + 1e-30)


def p95_db(x):
    return float(np.percentile(frame_db(x), 95))


def speech_power(x):
    """Mean power of the active frames (20 ms frames within 30 dB of the 95th-percentile frame): the signal side of every SNR here."""
    d = frame_db(x)
    act = d > np.percentile(d, 95) - 30
    m = len(x) // FR
    fr = x[: m * FR].reshape(m, FR).astype(np.float64)
    return float(np.mean(fr[act] ** 2))


def noise(kind, n, rng):
    w = rng.standard_normal(n)
    if kind == "white":
        return w
    f = np.fft.rfftfreq(n, 1 / FS)
    W = np.fft.rfft(w)
    W[1:] /= np.sqrt(f[1:] / 1000.0)  # pink: power ~ 1/f
    W[0] = 0
    return np.fft.irfft(W, n)


def add_noise(x, snr, kind, rng):
    v = noise(kind, len(x), rng)
    v *= np.sqrt(speech_power(x) / np.mean(v**2) / 10 ** (snr / 10))
    return (x + v).astype(np.float32)


def env_gain(x, target_db_fn, att_s, rel_s, hop=160):
    """Per-hop gain (dB) from a target function of the 10 ms frame level, smoothed with one-pole attack (gain falling) and
    release (gain rising) times; interpolated to samples."""
    m = len(x) // hop
    lv = 10 * np.log10(
        np.mean(x[: m * hop].reshape(m, hop).astype(np.float64) ** 2, axis=1) + 1e-30
    )
    tgt = target_db_fn(lv)
    a_att, a_rel = np.exp(-hop / FS / att_s), np.exp(-hop / FS / rel_s)
    g = np.empty(m)
    cur = tgt[0]
    for i in range(m):
        a = a_att if tgt[i] < cur else a_rel
        cur = a * cur + (1 - a) * tgt[i]
        g[i] = cur
    t = (np.arange(m) + 0.5) * hop
    return np.interp(np.arange(len(x)), t, g)


def gate(x, below_db):
    """Noise gate: digital zero when the 10 ms level is more than `below_db` under the take's 95th-percentile 20 ms frame;
    opens within 1 ms, closes over 20 ms after a 50 ms hold."""
    hop = 160
    thr = p95_db(x) - below_db
    m = len(x) // hop
    lv = 10 * np.log10(
        np.mean(x[: m * hop].reshape(m, hop).astype(np.float64) ** 2, axis=1) + 1e-30
    )
    open_ = lv > thr
    hold = 5
    o = open_.copy()
    last = -(10**9)
    for i in range(m):
        if open_[i]:
            last = i
        o[i] = i - last <= hold
    g = np.empty(m)
    cur = 1.0
    for i in range(m):
        cur = 1.0 if o[i] else cur * np.exp(-hop / FS / 0.020)
        g[i] = cur
    g[g < 1e-6] = 0.0
    gs = np.interp(np.arange(len(x)), (np.arange(m) + 0.5) * hop, g)
    gs = np.convolve(
        gs, np.ones(16) / 16, mode="same"
    )  # 1 ms smoothing of the opening step
    return (x * gs).astype(np.float32)


def fade(x, depth_db):
    """Noise-reduction fade: full gain while the 10 ms level is within 25 dB of the 95th-percentile frame, otherwise the gain
    falls towards -depth_db with a 300 ms time constant (rises back in 5 ms): the floor sinks through a pause."""
    thr = p95_db(x) - 25
    g = env_gain(
        x, lambda lv: np.where(lv > thr, 0.0, -depth_db), att_s=0.300, rel_s=0.005
    )
    return (x * 10 ** (g / 20)).astype(np.float32)


def agc(x, max_db):
    """Automatic gain: gain = target - level of a peak-hold envelope (10 ms attack, 1.5 s release), so speech stays near the
    95th-percentile level and the gain rises in pauses, capped at +max_db (the pause floor climbs up to max_db)."""
    hop = 160
    m = len(x) // hop
    lv = 10 * np.log10(
        np.mean(x[: m * hop].reshape(m, hop).astype(np.float64) ** 2, axis=1) + 1e-30
    )
    a_att, a_rel = np.exp(-hop / FS / 0.010), np.exp(-hop / FS / 1.5)
    env = np.empty(m)
    cur = lv[0]
    for i in range(m):
        a = a_att if lv[i] > cur else a_rel
        cur = a * cur + (1 - a) * lv[i]
        env[i] = cur
    tgt = np.percentile(lv, 95)
    g = np.clip(tgt - env, -20.0, max_db)
    gs = np.interp(np.arange(len(x)), (np.arange(m) + 0.5) * hop, g)
    y = x * 10 ** (gs / 20)
    return (y / max(1.0, np.max(np.abs(y)) / 0.98)).astype(np.float32)


def clip_at(x, frac):
    """Scale so that `frac` of the samples exceed full scale, then hard-clip at +-1."""
    a = np.abs(x)
    c = np.quantile(a, 1 - frac)
    return np.clip(x / c, -1.0, 1.0).astype(np.float32)


def quiet(x, p95_target, rng):
    """Speech at a lower level (p95 of 20 ms RMS = p95_target dBFS) over a fixed device floor (white, -91 dBFS rms, about a
    65 dB-SNR MEMS microphone at -26 dBFS sensitivity), quantised to 16 bits."""
    y = x * 10 ** ((p95_target - p95_db(x)) / 20) + 10 ** (
        -91 / 20
    ) * rng.standard_normal(len(x))
    return (np.round(y * 32767) / 32767).astype(np.float32)


def lowpass(x, fc, hp=None):
    sos = signal.butter(8, fc, "lowpass", fs=FS, output="sos")
    y = signal.sosfilt(sos, x)
    if hp:
        y = signal.sosfilt(signal.butter(4, hp, "highpass", fs=FS, output="sos"), y)
    return y.astype(np.float32)


def webrtc(x, ns, ag):
    """WebRTC audio processing (webrtc-noise-gain 1.3.0: noise suppression level ns 0-4, AGC target -ag dBFS, 0 = off; it
    always high-passes): the browser's processing, an older library version, as a stand-in."""
    from webrtc_noise_gain import AudioProcessor

    ap = AudioProcessor(ag, ns)
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2")
    n = len(pcm) // 160 * 160
    out = bytearray()
    for i in range(0, n, 160):
        out += ap.Process10ms(pcm[i : i + 160].tobytes()).audio
    y = np.frombuffer(bytes(out), "<i2").astype(np.float32) / 32768.0
    return np.concatenate([y, np.zeros(len(x) - len(y), np.float32)])


def deep_filter(x, atten, pf, exe):
    """DeepFilterNet3 (deep-filter 0.5.6 CLI, embedded model) at 48 kHz, delay-compensated: an open neural noise suppressor
    as a stand-in for Voice Isolation (whose model is not available)."""
    with tempfile.TemporaryDirectory() as d:
        up = signal.resample_poly(x, 3, 1).astype(np.float32)
        write_wav(os.path.join(d, "in.wav"), up, 48000, pcm16=True)
        cmd = (
            [exe, "-D", "-a", str(atten), "-o", os.path.join(d, "o")]
            + (["--pf"] if pf else [])
            + [os.path.join(d, "in.wav")]
        )
        subprocess.run(cmd, check=True, capture_output=True)
        with wave.open(os.path.join(d, "o", "in.wav")) as w:
            b = w.readframes(w.getnframes())
            y = (
                (np.frombuffer(b, "<i2").astype(np.float32) / 32768.0)
                if w.getsampwidth() == 2
                else np.frombuffer(b, "<f4")
            )
    y = signal.resample_poly(y, 1, 3).astype(np.float32)
    y = y[: len(x)]
    return np.concatenate([y, np.zeros(len(x) - len(y), np.float32)])


def write_wav(p, x, fs=FS, pcm16=False):
    with open(p, "wb") as f:
        if pcm16:
            d = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2").tobytes()
            fmt, bits = 1, 16
        else:
            d = np.asarray(x, "<f4").tobytes()
            fmt, bits = 3, 32
        ba = bits // 8
        f.write(
            b"RIFF"
            + (36 + len(d)).to_bytes(4, "little")
            + b"WAVEfmt "
            + (16).to_bytes(4, "little")
        )
        f.write(
            fmt.to_bytes(2, "little")
            + (1).to_bytes(2, "little")
            + fs.to_bytes(4, "little")
            + (fs * ba).to_bytes(4, "little")
        )
        f.write(
            ba.to_bytes(2, "little")
            + bits.to_bytes(2, "little")
            + b"data"
            + len(d).to_bytes(4, "little")
            + d
        )


# condition -> (problem, severity label, function(x, take, rng, exe) -> audio or None (not applicable), reference condition)
def conds():
    C = {
        "clean": ("clean", "-", lambda x, t, r, e: x, None),
        # control: an inaudible perturbation, to show how much the measures move for any change of the samples at all
        "control": (
            "control",
            "pink 45 dB",
            lambda x, t, r, e: add_noise(x, 45, "pink", r),
            "clean",
        ),
    }
    for kind in ("white", "pink"):
        for snr in (30, 25, 20, 15, 12, 10, 5):
            C[f"noise_{kind}_{snr}"] = (
                "noise",
                f"{kind} {snr} dB",
                lambda x, t, r, e, k=kind, s=snr: add_noise(x, s, k, r),
                "clean",
            )
    for lv in (-45, -55, -60, -65, -70):
        C[f"quiet_{-lv}"] = (
            "quiet",
            f"{lv} dBFS",
            lambda x, t, r, e, v=lv: quiet(x, v, r),
            "clean",
        )
    for fr in (0.0001, 0.0005, 0.002, 0.01, 0.03):
        C[f"clip_{fr:g}"] = (
            "clipping",
            f"{100 * fr:g}% samples",
            lambda x, t, r, e, f=fr: clip_at(x, f),
            "clean",
        )
    # the problems that act on a noise floor get the same pink 30 dB noise draw as their reference take base30
    base = lambda x, t: add_noise(x, 30, "pink", rng_for("base30", t["id"]))
    C["base30"] = ("base", "pink 30 dB", lambda x, t, r, e: base(x, t), "clean")
    for b in (30, 25, 20, 15):
        C[f"gate_{b}"] = (
            "gate",
            f"-{b} dB re p95",
            lambda x, t, r, e, b=b: gate(base(x, t), b),
            "base30",
        )
    for d in (6, 12, 20, 30):
        C[f"fade_{d}"] = (
            "nr-fade",
            f"{d} dB",
            lambda x, t, r, e, d=d: fade(base(x, t), d),
            "base30",
        )
    for g in (3, 6, 12, 20):
        C[f"agc_{g}"] = (
            "auto-volume",
            f"+{g} dB max",
            lambda x, t, r, e, g=g: agc(base(x, t), g),
            "base30",
        )
    for ns in (1, 2, 3, 4):
        C[f"webrtc_ns{ns}"] = (
            "browser",
            f"WebRTC NS {ns}",
            lambda x, t, r, e, n=ns: webrtc(base(x, t), n, 0),
            "base30",
        )
    C["webrtc_hpf"] = (
        "browser",
        "WebRTC high-pass only",
        lambda x, t, r, e: webrtc(base(x, t), 0, 0),
        "base30",
    )
    C["webrtc_agc"] = (
        "browser",
        "WebRTC AGC",
        lambda x, t, r, e: webrtc(base(x, t), 0, 3),
        "base30",
    )
    C["webrtc_ns2_agc"] = (
        "browser",
        "WebRTC NS 2 + AGC",
        lambda x, t, r, e: webrtc(base(x, t), 2, 3),
        "base30",
    )
    for a, pf in ((12, False), (24, False), (100, False), (100, True)):
        C[f"vi_{a}{'_pf' if pf else ''}"] = (
            "voice-isolation",
            f"DFN3 {a} dB{' +pf' if pf else ''}",
            lambda x, t, r, e, a=a, pf=pf: deep_filter(base(x, t), a, pf, e),
            "base30",
        )
    C["vi_100_snr15"] = (
        "voice-isolation",
        "DFN3 100 dB, pink 15 dB in",
        lambda x, t, r, e: deep_filter(add_noise(x, 15, "pink", r), 100, False, e),
        "clean",
    )
    for fc, hp, lab in (
        (7000, None, "7 kHz"),
        (5500, None, "5.5 kHz"),
        (4000, None, "4 kHz"),
        (3400, None, "3.4 kHz"),
        (3400, 300, "300-3400 Hz"),
    ):
        C[f"band_{fc}{'_hp' if hp else ''}"] = (
            "band-limit",
            lab,
            lambda x, t, r, e, fc=fc, hp=hp: lowpass(x, fc, hp),
            "clean",
        )
    C["nopause"] = ("no-pauses", "sentences abutted", None, "clean")
    for k in (1, 2, 3, 4):
        C[f"short_{k}"] = ("few-vowels", f"first {k}/6 of the units", None, "clean")
    return C


def units_text(units):
    return " ".join(u[2] for u in units)


def build(cond, fn, x, take, rng, exe):
    units = take["units"]
    if cond == "nopause":
        if take["corpus"] != "vctk":
            return None, None
        seg = [x[int(round(a * FS)) : int(round(b * FS))] for a, b, _ in units]
        return np.concatenate(seg), units_text(units)
    if cond.startswith("short_"):
        k = int(cond.split("_")[1])
        n = max(1, int(np.ceil(k * len(units) / 6)))
        if n >= len(units):
            return None, None
        end = units[n - 1][1] + (0.5 if take["corpus"] == "vctk" else 0.0)
        return x[: int(round(end * FS))].copy(), units_text(units[:n])
    return fn(x, take, rng, exe), units_text(units)


def props(y):
    d = frame_db(y)
    return {
        "dur_s": round(len(y) / FS, 2),
        "p95_db": round(float(np.percentile(d, 95)), 2),
        "clip_frac": float(np.mean(np.abs(y) >= 0.999)),
        "zero_frame_frac": round(float(np.mean(d < -90)), 4),
    }


def one_take(args):
    out, tid, take, only, exe = args
    C = conds()
    x = np.load(os.path.join(out, "clean", tid + ".npy"))
    t = dict(take, id=tid)
    man, info = [], {}
    for cond, (prob, sev, fn, ref) in C.items():
        if only and cond not in only:
            continue
        y, text = build(cond, fn, x, t, rng_for(cond, tid), exe)
        if y is None:
            continue
        rel = f"wav/{cond}/{tid}.wav"
        os.makedirs(os.path.join(out, "wav", cond), exist_ok=True)
        write_wav(os.path.join(out, rel), y)
        pr = props(y)
        if ref == "base30":
            b = add_noise(x, 30, "pink", rng_for("base30", tid)).astype(np.float64)
            pr["floor_change_db"] = round(
                float(np.percentile(frame_db(y), 10) - np.percentile(frame_db(b), 10)),
                2,
            )
        info[f"{cond}|{tid}"] = pr
        meta = f"cond={cond};problem={prob};sex={t['sex']};corpus={t['corpus']}"
        man.append("\t".join([t["corpus"], tid, cond, rel, text, meta]))
    return man, info


def main():
    out = sys.argv[1]
    only = (
        sys.argv[sys.argv.index("--only") + 1].split(",")
        if "--only" in sys.argv
        else None
    )
    exe = (
        sys.argv[sys.argv.index("--deep-filter") + 1]
        if "--deep-filter" in sys.argv
        else "deep-filter"
    )
    jobs = (
        int(sys.argv[sys.argv.index("--jobs") + 1])
        if "--jobs" in sys.argv
        else os.cpu_count()
    )
    takes = json.load(open(os.path.join(out, "takes.json")))
    from multiprocessing import Pool

    with Pool(jobs) as pool:
        res = pool.map(
            one_take, [(out, tid, takes[tid], only, exe) for tid in sorted(takes)]
        )
    man = [l for m, _ in res for l in m]
    info = {k: v for _, i in res for k, v in i.items()}
    with open(os.path.join(out, "manifest.tsv"), "w") as f:
        f.write("".join(l + "\n" for l in man))
    C = conds()
    json.dump(
        {
            "order": list(C),
            "conditions": {k: [v[0], v[1], v[3]] for k, v in C.items()},
            "takes": info,
        },
        open(os.path.join(out, "conditions.json"), "w"),
        sort_keys=True,
    )
    print("takes", len(takes), "files", len(man))


if __name__ == "__main__":
    main()
