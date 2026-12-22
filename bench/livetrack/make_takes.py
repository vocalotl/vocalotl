"""Takes of the live passage tracking research (docs/research/prereg-live-passage-tracking.md): real sentence recordings joined into
readings with pauses, skips, false starts and going back; truth by construction.
usage: python3 -I make_takes.py vctk WORK SPEAKERS.json SET     (WORK from fetch_vctk.py; env CMUDICT)
       python3 -I make_takes.py round2 WORK                       (round 2: WORK from fetch2.py, units_libritts.json / units_saa.json;
                                                                   env CMUDICT; docs/research/prereg-live-tracking-round2.md)
       python3 -I make_takes.py espeak WORK                       (espeak-ng readings of the four app passages, faithful, clean)
Writes WORK/sent/<spk>_<text>_<i>.f32 (sentence files, 16 kHz f32), WORK/refs.tsv (strict word times, align_cli output),
WORK/takes/<id>.f32, WORK/takes.tsv (live_eval input) and WORK/truth.json. Take id: <speaker>|<text>|<scenario>|<condition>."""

import hashlib, json, os, random, re, subprocess, sys

import numpy as np
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
sys.path.insert(0, os.path.join(ROOT, "crates/align/train"))
import common  # noqa: E402

DATA = os.path.join(ROOT, "crates/align/data")
CLI = os.path.join(ROOT, "crates/align/target/release/align_cli")
MODEL = os.path.join(ROOT, "crates/align/models/align.bin")
SR = 16000
GROUPS = {"stella": range(1, 6), "rainbow": range(6, 12), "rainbow_rest": range(12, 19)}
SCEN = ["faithful", "pauses", "skip", "false_start", "go_back"]
APP = ["rainbow", "wind", "bakery", "storm"]
VOICES = ["en-us+m3", "en-us+f3", "en-gb+m1", "en-gb+f2"]


def sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]


def app_passage(pid):
    """(graph words, sentence texts) of an app passage; the committed graph, sentences of the committed text."""
    txt = open(f"{DATA}/{pid}.txt").read()
    words = [
        [list(map(int, v.split(","))) for v in w.split("|")]
        for w in open(f"{DATA}/{pid}.graph").read().strip().split(";")
        if w.strip()
    ]
    sents = sentences(txt)
    assert sum(len(common.words_of(s)) for s in sents) == len(words), pid
    return words, sents


def gtext(words):
    return common.graph_text(words)


def rng_for(*k):
    return random.Random(
        int(hashlib.sha256(":".join(map(str, k)).encode()).hexdigest()[:16], 16)
    )


def f32(path):
    return np.fromfile(path, dtype="<f4")


def ft(frame):  # left edge of an aligner frame, seconds
    return 0.0075 + 0.01 * frame


def strict_refs(work, items):
    """items: (key, f32 path, graph words) -> {key: [(start_s, end_s) per word]} from the strict alignment (align_cli)."""
    rows = [f"{k}\t{p}\t{gtext(w)}\tstrict" for k, p, w in items]
    open(f"{work}/refs_batch.tsv", "w").write("\n".join(rows) + "\n")
    subprocess.run(
        [CLI, MODEL, f"{work}/refs_batch.tsv", f"{work}/refs.tsv"], check=True
    )
    out = {}
    for l in open(f"{work}/refs.tsv"):
        f = l.rstrip("\n").split("\t")
        if f[1] == "V":
            out.setdefault(f[0], {})[int(f[2])] = (ft(int(f[5])), ft(int(f[6])))
    res = {}
    for k, _, w in items:
        d = out.get(k, {})
        if len(d) != len(w):
            print(
                "strict alignment incomplete, dropped:", k, len(d), len(w), flush=True
            )
            continue
        res[k] = [d[i] for i in range(len(w))]
    return res


def pink(n, rs):
    x = rs.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.arange(len(X))
    f[0] = 1
    y = np.fft.irfft(X / np.sqrt(f), n)
    return y / (np.std(y) + 1e-12)


def build(work, units, conds, scens):
    """units: list of dict(spk, text, words (graph), starts, sents: [(f32 path, [(start_s, end_s) per word])])."""
    os.makedirs(f"{work}/takes", exist_ok=True)
    takes, truth = [], {}
    sos = butter(4, [300, 3400], btype="bandpass", fs=SR, output="sos")
    for u in units:
        n = len(u["sents"])
        aud = [f32(p) for p, _ in u["sents"]]
        for sc in scens:
            r = rng_for("20261221", u["spk"], u["text"], sc)
            gap = lambda: r.uniform(0.25, 0.8)
            # plan: list of ("read", sentence, w_from, w_to, follows) and ("gap", seconds)
            plan = [("gap", 1.0)]

            def read_all(order, follows0):
                for q, i in enumerate(order):
                    plan.append(
                        (
                            "read",
                            i,
                            0,
                            len(u["sents"][i][1]),
                            follows0 if q == 0 else "order",
                        )
                    )
                    plan.append(("gap", gap()))

            if sc == "faithful":
                read_all(range(n), "first")
            elif sc == "pauses":
                b = r.randrange(0, n - 1)  # long pause after sentence b
                m = r.randrange(0, n)  # pause inside sentence m
                nw = len(u["sents"][m][1])
                cut = max(1, min(nw - 1, int(round(r.uniform(0.25, 0.75) * nw))))
                for i in range(n):
                    fol = "first" if i == 0 else "order"
                    if i == m and nw >= 2:
                        plan += [
                            ("read", i, 0, cut, fol),
                            ("gap", r.uniform(3, 8)),
                            ("read", i, cut, nw, "cont"),
                        ]
                    else:
                        plan.append(("read", i, 0, len(u["sents"][i][1]), fol))
                    plan.append(("gap", r.uniform(3, 8) if i == b else gap()))
            elif sc == "skip":
                k = r.randrange(1, n - 1)
                order = [i for i in range(n) if i != k]
                for q, i in enumerate(order):
                    plan.append(
                        (
                            "read",
                            i,
                            0,
                            len(u["sents"][i][1]),
                            "first" if q == 0 else ("skip" if i == k + 1 else "order"),
                        )
                    )
                    plan.append(("gap", gap()))
            elif sc == "false_start":
                k = r.randrange(1, n)
                nw = len(u["sents"][k][1])
                cut = max(1, min(nw - 1, int(r.uniform(0.3, 0.7) * nw)))
                for i in range(n):
                    if i == k:
                        plan += [
                            ("read", i, 0, cut, "order"),
                            ("gap", r.uniform(0.4, 1.0)),
                            ("read", i, 0, nw, "restart"),
                        ]
                    else:
                        plan.append(
                            (
                                "read",
                                i,
                                0,
                                len(u["sents"][i][1]),
                                "first" if i == 0 else "order",
                            )
                        )
                    plan.append(("gap", gap()))
            elif sc == "go_back":
                k = r.randrange(2, n)
                j = 0 if (r.random() < 0.5 or k - 2 < 1) else r.randrange(1, k - 1)
                for i in range(k + 1):
                    plan.append(
                        (
                            "read",
                            i,
                            0,
                            len(u["sents"][i][1]),
                            "first" if i == 0 else "order",
                        )
                    )
                    plan.append(("gap", gap()))
                plan[-1] = ("gap", r.uniform(0.4, 1.0))
                for q, i in enumerate(range(j, n)):
                    plan.append(
                        (
                            "read",
                            i,
                            0,
                            len(u["sents"][i][1]),
                            "back" if q == 0 else "order",
                        )
                    )
                    plan.append(("gap", gap()))
            plan[-1] = ("gap", 1.0)
            # render
            pieces, readings, t = [], [], 0
            for p in plan:
                if p[0] == "gap":
                    k = int(round(p[1] * SR))
                    pieces.append(np.zeros(k, dtype=np.float64))
                    t += k
                    continue
                _, i, w0, w1, fol = p
                wt = u["sents"][i][1]
                x = aud[i]
                a = 0 if w0 == 0 else int(round(0.5 * (wt[w0 - 1][1] + wt[w0][0]) * SR))
                b = (
                    len(x)
                    if w1 == len(wt)
                    else int(round(0.5 * (wt[w1 - 1][1] + wt[w1][0]) * SR))
                )
                seg = x[a:b].astype(np.float64)
                words = [
                    (
                        u["starts"][i] + w,
                        max(t, t + int(round(wt[w][0] * SR)) - a),
                        min(t + len(seg), t + int(round(wt[w][1] * SR)) - a),
                    )
                    for w in range(w0, w1)
                ]
                readings.append(
                    dict(s=i, a=t, b=t + len(seg), follows=fol, words=words)
                )
                pieces.append(seg)
                t += len(seg)
            take = np.concatenate(pieces)
            speech = np.concatenate([take[x["a"] : x["b"]] for x in readings])
            lvl = np.sqrt(np.mean(speech**2)) + 1e-9
            for cond in conds:
                rs = np.random.default_rng(
                    int(
                        hashlib.sha256(
                            f"20261221:{u['spk']}:{u['text']}:{sc}:{cond}".encode()
                        ).hexdigest()[:8],
                        16,
                    )
                )
                y = take + rs.standard_normal(len(take)) * 10 ** (-60 / 20)
                if cond == "phone":
                    y = sosfilt(sos, y)
                    y = y + pink(len(y), rs) * lvl * 10 ** (-15 / 20)
                y = np.clip(y, -1, 1).astype("<f4")
                tid = f"{u['spk']}|{u['text']}|{sc}|{cond}"
                fn = f"{work}/takes/{tid.replace('|', '_')}.f32"
                y.tofile(fn)
                takes.append(
                    f"{tid}\t{fn}\t{gtext(u['words'])}\t{','.join(map(str, u['starts']))}"
                )
                truth[tid] = dict(n=len(y), n_sent=n, readings=readings)
    open(f"{work}/takes.tsv", "w").write("\n".join(takes) + "\n")
    json.dump(truth, open(f"{work}/truth.json", "w"))
    print("takes", len(takes))


def vctk(work, speakers, sel):
    cmu = common.load_cmudict(os.environ["CMUDICT"])
    texts = json.load(open(f"{work}/texts.json"))
    spk = (
        json.load(open(speakers))[sel]
        if sel in ("explore", "confirm")
        else sel.split(",")
    )
    rw, rs = app_passage("rainbow")
    os.makedirs(f"{work}/sent", exist_ok=True)
    pre, items = [], []
    for s in spk:
        for g, rng in GROUPS.items():
            keys = [f"{s}_{n:03d}" for n in rng]
            if not all(
                k in texts and os.path.exists(f"{work}/wav/{k}.wav") for k in keys
            ):
                print("incomplete, dropped:", s, g, flush=True)
                continue
            if g == "rainbow":
                words, starts, per = rw, [], []
                for st in rs:
                    starts.append(sum(len(x) for x in per))
                    per.append(rw[starts[-1] : starts[-1] + len(common.words_of(st))])
            else:
                per = [
                    [cmu[w] for w in common.words_of(texts[k]) if w in cmu]
                    for k in keys
                ]
                words, starts = [w for p in per for w in p], [
                    sum(len(x) for x in per[:i]) for i in range(len(per))
                ]
            paths = []
            for i, k in enumerate(keys):
                p = f"{work}/sent/{s}_{g}_{i}.f32"
                if not os.path.exists(p):
                    pcm = subprocess.run(
                        [
                            "ffmpeg",
                            "-v",
                            "error",
                            "-i",
                            f"{work}/wav/{k}.wav",
                            "-ar",
                            "16000",
                            "-ac",
                            "1",
                            "-f",
                            "f32le",
                            "-",
                        ],
                        capture_output=True,
                        check=True,
                    ).stdout
                    open(p, "wb").write(pcm)
                paths.append(p)
                items.append((f"{s}|{g}|{i}", p, per[i]))
            pre.append(dict(spk=s, text=g, words=words, starts=starts, paths=paths))
    refs = strict_refs(work, items)
    units = []
    for u in pre:
        ks = [f"{u['spk']}|{u['text']}|{i}" for i in range(len(u["paths"]))]
        if not all(k in refs for k in ks):
            print("reference incomplete, dropped:", u["spk"], u["text"])
            continue
        units.append(
            dict(
                spk=u["spk"],
                text=u["text"],
                words=u["words"],
                starts=u["starts"],
                sents=[(p, refs[k]) for p, k in zip(u["paths"], ks)],
            )
        )
    build(work, units, ["clean", "phone"], SCEN)


def graph_of(cmu, sents):
    per = [[cmu[w] for w in common.words_of(t)] for t in sents]
    return (
        [w for p in per for w in p],
        [sum(len(x) for x in per[:i]) for i in range(len(per))],
        per,
    )


def pcm16k(wav, out):
    if not os.path.exists(out):
        pcm = subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                wav,
                "-ar",
                "16000",
                "-ac",
                "1",
                "-f",
                "f32le",
                "-",
            ],
            capture_output=True,
            check=True,
        ).stdout
        open(out, "wb").write(pcm)
    return out


def whole_alignments(work, items):
    """items: (key, f32 path, graph words) -> {key: {"strict": [(start_s, end_s) per word], "visits": [word...], "garb": frames,
    "span": frames}} (strict word times; the robust alignment's word visits in order and its garbage frames between its first and last word)."""
    batch = []
    for k, p, w in items:
        batch.append(f"{k}|strict\t{p}\t{gtext(w)}\tstrict")
        batch.append(f"{k}|robust\t{p}\t{gtext(w)}\trobust")
    open(f"{work}/whole_batch.tsv", "w").write("\n".join(batch) + "\n")
    subprocess.run(
        [CLI, MODEL, f"{work}/whole_batch.tsv", f"{work}/whole.tsv"], check=True
    )
    st, vis, seg = {}, {}, {}
    for l in open(f"{work}/whole.tsv"):
        f = l.rstrip("\n").split("\t")
        k, mode = f[0].rsplit("|", 1)
        if f[1] == "V":
            if mode == "strict":
                st.setdefault(k, {})[int(f[2])] = (ft(int(f[5])), ft(int(f[6])))
            else:
                vis.setdefault(k, []).append((int(f[2]), int(f[5]), int(f[6])))
        elif f[1] == "S" and mode == "robust":
            seg.setdefault(k, []).append((int(f[2]), int(f[6]), int(f[7])))
    out = {}
    for k, _, w in items:
        v = vis.get(k, [])
        a, b = (v[0][1], v[-1][2]) if v else (0, 0)
        garb = sum(
            max(0, min(e, b) - max(s, a)) for kind, s, e in seg.get(k, []) if kind == 1
        )
        out[k] = dict(
            strict=[st.get(k, {}).get(i) for i in range(len(w))],
            visits=[x[0] for x in v],
            garb=garb,
            span=max(1, b - a),
        )
    return out


def round2(work):
    """Units of fetch2.py: LibriTTS (one file per sentence, as VCTK) and SAA (one reading of the paragraph, cut into sentence files)."""
    cmu = common.load_cmudict(os.environ["CMUDICT"])
    os.makedirs(f"{work}/sent", exist_ok=True)
    pre, items, units = [], [], []
    lt = (
        json.load(open(f"{work}/units_libritts.json"))
        if os.path.exists(f"{work}/units_libritts.json")
        else {}
    )
    for u, v in sorted(lt.items()):
        words, starts, per = graph_of(cmu, v["sents"])
        paths = [
            pcm16k(f"{work}/wav/{k}.wav", f"{work}/sent/{u}_{i}.f32")
            for i, k in enumerate(v["keys"])
        ]
        items += [(f"{u}|libritts|{i}", p, per[i]) for i, p in enumerate(paths)]
        pre.append(
            dict(spk=u, text="libritts", words=words, starts=starts, paths=paths)
        )
    refs = strict_refs(work, items) if items else {}
    for q in pre:
        ks = [f"{q['spk']}|{q['text']}|{i}" for i in range(len(q["paths"]))]
        if not all(k in refs for k in ks):
            print("reference incomplete, dropped:", q["spk"], q["text"])
            continue
        units.append(
            dict(
                spk=q["spk"],
                text=q["text"],
                words=q["words"],
                starts=q["starts"],
                sents=[(p, refs[k]) for p, k in zip(q["paths"], ks)],
            )
        )
    sa = (
        json.load(open(f"{work}/units_saa.json"))
        if os.path.exists(f"{work}/units_saa.json")
        else {}
    )
    whole = []
    for u, v in sorted(sa.items()):
        words, starts, per = graph_of(cmu, v["sents"])
        whole.append(
            (
                u,
                pcm16k(f"{work}/wav/{v['keys'][0]}.wav", f"{work}/sent/{u}_whole.f32"),
                words,
                starts,
            )
        )
    al = whole_alignments(work, [(u, p, w) for u, p, w, _ in whole]) if whole else {}
    drop = dict(order=0, garbage=0)
    for u, p, words, starts in whole:
        a = al[u]
        # a reading of the text without restarts: the robust alignment's word visits only go forward (no repeat, no going back) and
        # cover at least 90 % of the words, with at most 5 % garbage frames between its first and last word
        v = a["visits"]
        if (
            any(y <= x for x, y in zip(v, v[1:]))
            or len(set(v)) < 0.9 * len(words)
            or any(x is None for x in a["strict"])
        ):
            drop["order"] += 1
            continue
        if a["garb"] > 0.05 * a["span"]:
            drop["garbage"] += 1
            continue
        x = f32(p)
        wt = a["strict"]
        ends = [starts[i + 1] for i in range(len(starts) - 1)]
        cuts = (
            [0]
            + [int(round(0.5 * (wt[e - 1][1] + wt[e][0]) * SR)) for e in ends]
            + [len(x)]
        )
        sents = []
        for i in range(len(starts)):
            sp = f"{work}/sent/{u}_{i}.f32"
            x[cuts[i] : cuts[i + 1]].astype("<f4").tofile(sp)
            w1 = starts[i + 1] if i + 1 < len(starts) else len(words)
            off = cuts[i] / SR
            sents.append(
                (sp, [(wt[w][0] - off, wt[w][1] - off) for w in range(starts[i], w1)])
            )
        units.append(
            dict(spk=u, text="stella_saa", words=words, starts=starts, sents=sents)
        )
    print(
        "saa readings",
        len(whole),
        "dropped (not a clean reading of the text):",
        drop,
        flush=True,
    )
    json.dump(
        dict(
            saa_readings=len(whole),
            saa_dropped=drop,
            libritts_units=len(lt),
            units=len(units),
        ),
        open(f"{work}/units_used.json", "w"),
    )
    build(work, units, ["clean", "phone"], SCEN)


def espeak(work, scens=("faithful",)):
    os.makedirs(f"{work}/sent", exist_ok=True)
    pre, items = [], []
    for pid in APP:
        words, sents = app_passage(pid)
        starts, per = [], []
        for st in sents:
            starts.append(sum(len(x) for x in per))
            per.append(words[starts[-1] : starts[-1] + len(common.words_of(st))])
        for v in VOICES:
            paths = []
            for i, st in enumerate(sents):
                p = f"{work}/sent/es-{v}_{pid}_{i}.f32"
                if not os.path.exists(p):
                    wav = subprocess.run(
                        ["espeak-ng", "-v", v, "-s", "160", "--stdout", st],
                        capture_output=True,
                        check=True,
                    ).stdout
                    pcm = subprocess.run(
                        [
                            "ffmpeg",
                            "-v",
                            "error",
                            "-i",
                            "pipe:0",
                            "-ar",
                            "16000",
                            "-ac",
                            "1",
                            "-f",
                            "f32le",
                            "-",
                        ],
                        input=wav,
                        capture_output=True,
                        check=True,
                    ).stdout
                    open(p, "wb").write(pcm)
                paths.append(p)
                items.append((f"es-{v}|{pid}|{i}", p, per[i]))
            pre.append(
                dict(spk=f"es-{v}", text=pid, words=words, starts=starts, paths=paths)
            )
    refs = strict_refs(work, items)
    units = [
        dict(
            spk=u["spk"],
            text=u["text"],
            words=u["words"],
            starts=u["starts"],
            sents=[
                (p, refs[f"{u['spk']}|{u['text']}|{i}"])
                for i, p in enumerate(u["paths"])
            ],
        )
        for u in pre
    ]
    build(work, units, ["clean"], list(scens))


if __name__ == "__main__":
    if sys.argv[1] == "vctk":
        vctk(sys.argv[2], sys.argv[3], sys.argv[4])
    elif sys.argv[1] == "round2":
        round2(sys.argv[2])
    elif sys.argv[1] == "espeak-all":  # rehearsal of the scenario plumbing only
        espeak(sys.argv[2], SCEN)
    else:
        espeak(sys.argv[2])
