"""Test streams of the whole-vowel study (docs/research/prereg-live-vowels-3.md). Prints counts only.
   w3_data.py corpus ARM SET OUT [--cv-work DIR --cv-list LIST.txt]    Montreal Forced Aligner corpus: OUT/<spk>/<spk>-<nn>.flac + .lab, OUT/sex.json
       ARM clean (LibriSpeech), free (EdAcc pseudo-utterances of pf_prep.py), phone (Common Voice: a commonvoice.py --sessions output);
       SET explore or confirm, speakers of w3_speakers.json (phone: the private list, split SET)
   w3_data.py check PACKS OUT      phone explore: the `check` speakers of the private packs of the last study (never trained on), as a corpus with labels
   w3_data.py held SET OUT         held vowels (Saarbruecken Voice Database, CC BY 4.0): a, i, u at normal, low and high pitch, joined
   w3_data.py streams ARM CORPUS LABELS.parquet OUT [--pools DIR]      per speaker its utterances joined with 0.3 s of silence, at most TARGET_S
Streams: OUT/<arm>/<cond>/<spk>.i16 (16 kHz int16) and OUT/<arm>/<spk>.npz: phone intervals (start, end, cls as train/classes.json), utterances
(u0, u1, text), sex. Conditions: clean arm clean, noise (DEMAND at 10 dB) and sim (EQ, unseen room, DEMAND 10-25 dB, unseen codec), as stage A."""

import argparse, glob, hashlib, io, json, os, sys, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [
    HERE,
    os.path.join(HERE, "../../crates/align/train"),
    os.path.join(HERE, "../../crates/pipeline/adapters"),
    os.path.join(HERE, "../held"),
]
from w3_groups import few

FS, GAP_S, TARGET_S = 16000, 0.3, 90.0
CONDS = {"clean": "clean", "noise": "noise_snr10", "sim": "phone"}
HELD = [(v, p) for p in ("n", "l", "h") for v in ("a", "i", "u")]


def order(s):
    return hashlib.sha256(f"20261222:w3:{s}".encode()).hexdigest()


def save_corpus(out, spk, sex, units):
    """units: [(text, 16 kHz audio)]"""
    import soundfile as sf

    os.makedirs(f"{out}/{spk}", exist_ok=True)
    for j, (text, x) in enumerate(units):
        sf.write(f"{out}/{spk}/{spk}-{j:02d}.flac", np.asarray(x), FS, subtype="PCM_16")
        open(f"{out}/{spk}/{spk}-{j:02d}.lab", "w", encoding="utf-8").write(
            text.lower() + "\n"
        )
    p = f"{out}/sex.json"
    d = json.load(open(p)) if os.path.exists(p) else {}
    d[spk] = sex
    json.dump(d, open(p, "w"))


def until(units, s=TARGET_S):
    tot, out = 0.0, []
    for u in units:
        if tot >= s:
            break
        out.append(u)
        tot += len(u[1]) / FS + GAP_S
    return out


def corpus(a):
    import soundfile as sf, pf_prep as PR

    n = 0
    if a.arm == "phone":
        want = {}
        for l in open(a.cv_list, encoding="utf-8"):
            f = l.rstrip("\n").split("\t")
            if f[5] == a.set:
                want[f[0]] = f[3]
        by = {}
        for l in open(f"{a.cv_work}/manifest.tsv", encoding="utf-8"):
            f = l.rstrip("\n").split("\t")
            if len(f) > 4 and f[1] in want:
                by.setdefault(f[1], []).append(
                    (int(f[2].rsplit("_", 1)[1]), f[3], f[4])
                )
        for s, rs in sorted(by.items()):
            us = []
            for _, wav, text in sorted(rs):
                x, fs = sf.read(f"{a.cv_work}/{wav}", dtype="float64", always_2d=True)
                us.append((PR.clean(text), PR.to16k(x, fs)))
            save_corpus(a.out, s, want[s], until(us))
            n += 1
    else:
        d = json.load(open(f"{HERE}/w3_speakers.json"))[a.arm][a.set]
        sex = {s: sx for sx in "FM" for s in d[sx]}
        if a.arm == "free":
            segs = PR.edacc_segments(set(sex))
            for s in sorted(sex):
                us = until(PR.pseudo_utts(sorted(segs[s], key=lambda r: r[0])))
                if sum(len(x) for _, x in us) / FS < 30:
                    continue
                save_corpus(a.out, s, sex[s], us)
                n += 1
        else:
            import librispeech as ls

            sub = {"explore": "train-clean-100", "confirm": "train-clean-360"}[a.set]
            utts = {s: {} for s in sex}
            for path in ls.hf_files(sub):
                if not {
                    str(v)
                    for v in ls.hf_open(path)
                    .read(columns=["speaker_id"])
                    .column(0)
                    .to_pylist()
                } & set(sex):
                    continue
                pf, dest = ls.hf_download(path, a.out + "_raw")
                for g in range(pf.metadata.num_row_groups):
                    for r in pf.read_row_group(g).to_pylist():
                        if str(r["speaker_id"]) in sex:
                            utts[str(r["speaker_id"])][r["id"]] = (
                                r["text"],
                                r["audio"]["bytes"],
                            )
                pf.close()
                os.remove(dest)
            for s in sorted(sex):
                us, tot = [], 0.0
                for u in sorted(utts[s], key=order):
                    if tot >= TARGET_S:
                        break
                    x, fs = sf.read(
                        io.BytesIO(utts[s][u][1]), dtype="float64", always_2d=True
                    )
                    us.append((PR.clean(utts[s][u][0]), PR.to16k(x, fs)))
                    tot += len(us[-1][1]) / FS + GAP_S
                save_corpus(a.out, s, sex[s], us)
                n += 1
    print("corpus", a.arm, a.set, "speakers", few(n))


def check(a):
    import pandas as pd, soundfile as sf

    rows = []
    for p in sorted(glob.glob(f"{a.packs}/*/labels.parquet")):
        df = pd.read_parquet(p)
        df = df[df.split == "check"]
        for r in df.itertuples():
            s = r.identifier.rsplit("-", 1)[0]
            os.makedirs(f"{a.out}/{s}", exist_ok=True)
            os.replace(
                f"{os.path.dirname(p)}/corpus/{s}/{r.identifier}.flac",
                f"{a.out}/{s}/{r.identifier}.flac",
            )
        rows.append(df)
    df = pd.concat(rows)
    json.dump(
        {i.rsplit("-", 1)[0]: sx for i, sx in zip(df.identifier, df.sex)},
        open(f"{a.out}/sex.json", "w"),
    )
    df.to_parquet(f"{a.out}.parquet", index=False)
    print(
        "check speakers",
        df.identifier.str.rsplit(pat="-", n=1).str[0].nunique(),
        "clips",
        len(df),
    )


def write_stream(out, arm, cond, spk, x):
    os.makedirs(f"{out}/{arm}/{cond}", exist_ok=True)
    (np.round(np.clip(x, -1, 1) * 32767)).astype(np.int16).tofile(
        f"{out}/{arm}/{cond}/{spk}.i16"
    )


def streams(a):
    import pandas as pd, soundfile as sf, common

    lab = pd.read_parquet(a.labels).set_index("identifier")
    sex = json.load(open(f"{a.corpus}/sex.json"))
    conds = {"raw": None}
    if a.arm == "clean":
        import evalsets, codec

        cs = evalsets.conditions("test", a.pools)
        conds = {k: cs[v] for k, v in CONDS.items()}
        tmp = codec.Tmp().__enter__()
    n = drop = 0
    gap = np.zeros(int(GAP_S * FS), np.float32)
    for spk in sorted(sex):
        xs, o, iv, us = [gap], len(gap), [], []
        for f in sorted(glob.glob(f"{a.corpus}/{spk}/*.flac")):
            u = os.path.basename(f)[:-5]
            if u not in lab.index or "[UNK]" in set(lab.loc[u].phones):
                drop += 1
                continue
            r = lab.loc[u]
            x = sf.read(f, dtype="float32")[0]
            if o / FS >= TARGET_S:
                break
            for p, s, e in zip(r.phones, r.start, r.end):
                iv.append(
                    (
                        o / FS + s,
                        o / FS + e,
                        common.CID.get(common.strip(p), 0)
                        if p not in common.SILS
                        else 0,
                    )
                )
            t = f[:-5] + ".lab"
            us.append(
                (
                    o / FS,
                    (o + len(x)) / FS,
                    open(t, encoding="utf-8").read().strip()
                    if os.path.exists(t)
                    else "",
                )
            )
            xs += [x, gap]
            o += len(x) + len(gap)
        if o / FS < 25:
            continue
        x = np.concatenate(xs)
        iv = np.array(iv)
        n += 1
        for name, fn in conds.items():
            y = (
                x
                if fn is None
                else fn(
                    x.copy(),
                    np.random.default_rng(
                        [zlib.crc32(name.encode()), zlib.crc32(spk.encode())]
                    ),
                    tmp,
                )
            )
            write_stream(a.out, a.arm, name, spk, y)
        np.savez(
            f"{a.out}/{a.arm}/{spk}.npz",
            start=iv[:, 0],
            end=iv[:, 1],
            cls=iv[:, 2].astype(np.int8),
            u0=[u[0] for u in us],
            u1=[u[1] for u in us],
            text=np.array([u[2] for u in us]),
            sex=sex[spk],
        )
    print("streams", a.arm, "speakers", few(n), "utterances dropped", few(drop))


def held(a):
    import svd, common, pf_prep as PR
    from raw_prep import stretched

    d = json.load(open(f"{HERE}/w3_speakers.json"))["held"][a.set]
    z = svd.open_zip()
    names = {n.split("/")[-1]: n for n in z.namelist()}
    n = 0
    for sx in "FM":
        for spk, sess in d[sx]:
            x, iv, o = [np.zeros(FS // 2)], [], 0.5
            for v, p in HELD:
                k = names.get(f"{sess}-{v}_{p}.nsp")
                if not k:
                    continue
                rate, raw = svd.nsp(z.read(k))
                y = PR.to16k(np.frombuffer(raw, "<i2") / 32768.0, rate)
                iv.append(
                    (
                        o,
                        o + len(y) / FS,
                        common.CID[{"a": "aa", "i": "iy", "u": "uw"}[v]],
                    )
                )
                x += [y, np.zeros(FS // 2)]
                o += len(y) / FS + 0.5
            if not iv:
                continue
            iv = np.array(iv)
            n += 1
            write_stream(a.out, "held", "raw", f"s{spk}", np.concatenate(x))
            np.savez(
                f"{a.out}/held/s{spk}.npz",
                start=iv[:, 0],
                end=iv[:, 1],
                cls=iv[:, 2].astype(np.int8),
                u0=[],
                u1=[],
                text=np.array([]),
                sex=sx,
            )
            # one hold of 5 s per stream: on its own, and after the session's sentence said three times
            say = names.get(f"{sess}-phrase.nsp") if sess else None
            for v, p in HELD:
                k = names.get(f"{sess}-{v}_{p}.nsp")
                if p != "n" or not k:
                    continue
                rate, raw = svd.nsp(z.read(k))
                y = stretched(PR.to16k(np.frombuffer(raw, "<i2") / 32768.0, rate), 5)
                arms = {"heldalone": [np.zeros(FS // 2)]}
                if say:
                    rate, raw = svd.nsp(z.read(say))
                    q = PR.to16k(np.frombuffer(raw, "<i2") / 32768.0, rate)
                    arms["heldtalk"] = [np.zeros(FS // 2)] + [q, np.zeros(FS // 3)] * 3
                for arm, pre in arms.items():
                    t = sum(map(len, pre)) / FS
                    write_stream(
                        a.out,
                        arm,
                        "raw",
                        f"s{spk}_{v}",
                        np.concatenate([*pre, y, np.zeros(FS // 2)]),
                    )
                    np.savez(
                        f"{a.out}/{arm}/s{spk}_{v}.npz",
                        start=[t],
                        end=[t + len(y) / FS],
                        cls=np.array(
                            [common.CID[{"a": "aa", "i": "iy", "u": "uw"}[v]]], np.int8
                        ),
                        u0=[],
                        u1=[],
                        text=np.array([]),
                        sex=sx,
                    )
    print("held speakers", n)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("corpus")
    p.add_argument("arm")
    p.add_argument("set")
    p.add_argument("out")
    p.add_argument("--cv-work")
    p.add_argument("--cv-list")
    p = sp.add_parser("check")
    p.add_argument("packs")
    p.add_argument("out")
    p = sp.add_parser("held")
    p.add_argument("set")
    p.add_argument("out")
    p = sp.add_parser("streams")
    p.add_argument("arm")
    p.add_argument("corpus")
    p.add_argument("labels")
    p.add_argument("out")
    p.add_argument("--pools")
    a = ap.parse_args()
    globals()[a.cmd](a)
