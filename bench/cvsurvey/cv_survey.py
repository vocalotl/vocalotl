#!/usr/bin/env python3
"""Aggregate survey of a full Common Voice release: how many speakers, and how many are new to this project. Tables only, never audio.

  cv_survey.py --slug SLUG --older SLUG1,SLUG2 --work DIR --out counts.json [--tables validated,...]     env: GH_TOKEN

Reads the private copies (cv_store.py, mdc_fetch.py) part by part and stops as soon as the tables are read; never the Data Collective archive.
Old speaker = client id in an older subset, or hashed id in a committed speaker list, or any clip whose file name is in an older subset.
Output is aggregate only: speaker counts are rounded to 10 and anything under 10 is "<10" (so differences between cells name nobody either), clip
counts to 100. No id, clip name, sentence or free text is printed; an unexpected error prints only its type and line."""

import argparse, collections, hashlib, io, json, os, re, shutil, sys, tarfile, time, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, "../..")
sys.path[:0] = [HERE, os.path.join(REPO, "crates/pipeline/adapters")]
import commonvoice as CV  # noqa: E402
import cv_store as S  # noqa: E402
import sessions as SESS  # noqa: E402

WANTED = "validated,invalidated,other,clip_durations"
VALID = {"validated", "train", "dev", "test"}
STEPS = (5, 10, 20, 40)
# phrases of the predefined accents in the dataset's datasheet; contributors may also write their own text
ACCENTS = {
    "United States": "united states english",
    "England": "england english",
    "India and South Asia": "india and south asia",
    "Canada": "canadian english",
    "Scotland": "scottish english",
    "Australia": "australian english",
    "Southern Africa": "southern african",
    "New Zealand": "new zealand english",
    "Ireland": "irish english",
    "Philippines": "filipino",
    "Hong Kong": "hong kong english",
    "Singapore": "singaporean english",
    "Malaysia": "malaysian english",
    "Wales": "welsh english",
    "West Indies and Bermuda": "west indies and bermuda",
}


def r10(n):
    return "<10" if n < 10 else (n + 5) // 10 * 10


def clip_key(path):
    name = os.path.basename(path).encode()
    return int.from_bytes(hashlib.blake2b(name, digest_size=8).digest(), "big")


def rows_of(f):
    """(column names, iterator of field lists) of an unquoted TSV read as a stream; rows with another field count are None."""

    def split(l):
        return l.decode("utf-8", "replace").rstrip("\r\n").split("\t")

    head = split(f.readline())

    def it():
        for l in f:
            r = split(l)
            yield r if len(r) == len(head) else None

    return head, it()


class Speaker:
    __slots__ = (
        "ages",
        "accents",
        "labels",
        "n",
        "nums",
        "old_clip",
        "secs",
        "valid",
        "vlabels",
    )

    def __init__(self):
        self.labels, self.vlabels, self.ages, self.accents = set(), set(), set(), set()
        self.n = self.valid = 0
        self.nums, self.secs, self.old_clip = [], 0.0, False


class Survey:
    def __init__(self, old_clips=None):
        self.old_clips = old_clips or {}
        self.speakers, self.columns, self.buckets = {}, {}, collections.Counter()
        self.clip_speaker, self.durations = {}, {}
        self.malformed = self.shared = self.shared_same_id = self.no_number = 0

    def add_table(self, name, f):
        head, rows = rows_of(f)
        self.columns[name] = head
        if name == "clip_durations":
            for r in rows:
                if r is None:
                    self.malformed += 1
                    continue
                self.durations[clip_key(r[0])] = float(r[1]) / 1000
            return
        col = {c: i for i, c in enumerate(head)}
        ci, pi = col["client_id"], col["path"]
        gi, ai, xi = col["gender"], col["age"], col["accents"]
        for r in rows:
            if r is None:
                self.malformed += 1
                continue
            s = self.speakers.setdefault(r[ci], Speaker())
            key = clip_key(r[pi])
            s.n += 1
            self.buckets[name] += 1
            for i, dest in ((gi, s.labels), (ai, s.ages), (xi, s.accents)):
                if r[i].strip():
                    dest.add(r[i].strip())
            if name in VALID:
                s.valid += 1
                s.vlabels.add(r[gi].strip())
                self.clip_speaker[key] = s
                m = SESS.PATH_RE.fullmatch(os.path.basename(r[pi]))
                if m:
                    s.nums.append(int(m.group(1)))
                else:
                    self.no_number += 1
            if key in self.old_clips:
                s.old_clip = True
                self.shared += 1
                self.shared_same_id += self.old_clips[key] == CV.sid(r[ci])

    def finish(self):
        for k, s in self.clip_speaker.items():
            s.secs += self.durations.get(k, 0.0)


def label_group(labels):
    """F, M, other declared, none or conflicting, from the non-empty labels of a speaker."""
    ls = {l for l in labels if l.lower() not in CV.UNDECLARED}
    if not ls:
        return "none or not said"
    if len(ls) > 1:
        return "conflicting"
    code = CV.sex_code(next(iter(ls)))
    return code if code in ("F", "M") else "other declared"


def strict_label(s):
    """The label as the project's adapter keeps it: the same on every validated clip."""
    if len(s.vlabels) != 1:
        return "no validated clip" if not s.vlabels else "label changes"
    return label_group(s.vlabels)


def accent_group(texts):
    if not texts:
        return "none"
    t = " | ".join(texts).lower()
    hit = [g for g, phrase in ACCENTS.items() if phrase in t]
    if len(hit) > 1:
        return "several"
    return hit[0] if hit else "other or own words"


def age_group(ages):
    if len(ages) > 1:
        return "several"
    return next(iter(ages), "none")


def sessions(nums):
    """Clip counts of a speaker's sessions (rule of adapters/sessions.py)."""
    out, last = [], None
    for n in sorted(set(nums)):
        if last is None or n - last > SESS.GAP:
            out.append(0)
        out[-1] += 1
        last = n
    return out


def table(speakers, group):
    """{group: rounded counts of speakers, by validated clips, clips and hours}, largest first."""
    by = collections.defaultdict(list)
    for s in speakers:
        by[group(s)].append(s)
    out = {}
    for g in sorted(by, key=lambda g: (-len(by[g]), g)):
        ss = by[g]
        d = {"speakers": r10(len(ss))}
        for k in STEPS:
            d[f"valid>={k}"] = r10(sum(s.valid >= k for s in ss))
        big = len(ss) >= 10
        d["valid clips"] = (
            round(sum(s.valid for s in ss), -2) if big else "<10 speakers"
        )
        d["valid hours"] = (
            round(sum(s.secs for s in ss) / 3600) if big else "<10 speakers"
        )
        out[g] = d
    return out


def share(a, b):
    """Counts of a part and its whole, and the percentage when both the part and the rest are at least 10 (or the rest is 0)."""
    ok = a >= 10 and (b - a >= 10 or a == b)
    return {
        "part": r10(a),
        "of": r10(b),
        "percent": round(100 * a / b, 1) if ok else None,
    }


def report(sv, old_ids, known):
    """old_ids: hashed ids of the older subsets; known: hashed ids of the committed lists."""
    sv.finish()
    ids = {CV.sid(c): s for c, s in sv.speakers.items()}
    everyone = list(ids.values())
    by_id = {i for i in ids if i in old_ids or i in known}
    by_clip = {i for i, s in ids.items() if s.old_clip}
    new = [s for i, s in ids.items() if i not in by_id and i not in by_clip]
    fm = [s for s in new if strict_label(s) in ("F", "M")]
    live = {}
    for lab in ("F", "M"):
        ss = [sessions(s.nums) for s in fm if strict_label(s) == lab]
        live[lab] = {
            "a session of >=20 valid clips": r10(
                sum(max(z, default=0) >= 20 for z in ss)
            ),
            ">=2 sessions of >=12 valid clips": r10(
                sum(sum(n >= 12 for n in z) >= 2 for z in ss)
            ),
        }
    return {
        "columns": sv.columns,
        "clips by table": {k: round(v, -2) for k, v in sorted(sv.buckets.items())},
        "malformed rows": sv.malformed,
        "valid clips without a clip number": sv.no_number,
        "all: by gender label": table(everyone, lambda s: label_group(s.labels)),
        "all: by accent": table(everyone, lambda s: accent_group(s.accents)),
        "all: by age": table(everyone, lambda s: age_group(s.ages)),
        "all: total": table(everyone, lambda s: "all"),
        "stability": {
            "older client ids found here": share(
                len(old_ids & ids.keys()), len(old_ids)
            ),
            "older clip names found here": share(sv.shared, len(sv.old_clips)),
            "shared clips with the same client id": share(sv.shared_same_id, sv.shared),
            "committed list ids found here": share(len(known & ids.keys()), len(known)),
            "committed list ids not in the older subsets": r10(len(known - old_ids)),
        },
        "old speakers here": {
            "by id": r10(len(by_id)),
            "by clip name only": r10(len(by_clip - by_id)),
        },
        "new: total": table(new, lambda s: "new"),
        "new: by usable gender label": table(new, strict_label),
        "new, F or M: by gender and accent": table(
            fm, lambda s: f"{strict_label(s)} / {accent_group(s.accents)}"
        ),
        "new, F or M: by gender and age": table(
            fm, lambda s: f"{strict_label(s)} / {age_group(s.ages)}"
        ),
        "new, F or M: sessions": live,
    }


class Counting(io.RawIOBase):
    """Counts the compressed bytes read."""

    def __init__(self, raw):
        self.raw, self.n = raw, 0

    def readable(self):
        return True

    def readinto(self, buf):
        k = self.raw.readinto(buf) or 0
        self.n += k
        return k


def scan(raw, wanted, on_table):
    """Streams a tar.gz, calls on_table(name, file) for the wanted tables and stops once all are read. -> where the tables sit, bytes read"""
    src, left, seen, clips = Counting(raw), set(wanted), [], 0
    with tarfile.open(fileobj=io.BufferedReader(src, 1 << 20), mode="r|gz") as tf:
        for m in tf:
            tf.members = []  # tarfile keeps every header: 2.6 million clips would fill the memory
            base = os.path.basename(m.name)
            if m.isfile() and base.endswith(".mp3"):
                clips += 1
            elif m.isfile() and base.endswith(".tsv"):
                seen.append(
                    {
                        "table": base,
                        "clips before": clips,
                        "archive MB read": src.n // 10**6,
                    }
                )
                if base[:-4] in left:
                    on_table(base[:-4], tf.extractfile(m))
                    left.discard(base[:-4])
                    if not left:
                        break
    return {"tables in order": seen, "not found": sorted(left), "bytes": src.n}


def older(slugs, work):
    """({clip key: hashed speaker id}, {hashed speaker ids}) of the older subsets, from the tables before the first clip."""
    clips = {}
    for ds in slugs:
        tmp = os.path.join(work, "older")
        raw = CV.ReleaseStream(S.M.REPO, ds, tmp)
        n = 0
        with tarfile.open(fileobj=io.BufferedReader(raw, 1 << 20), mode="r|gz") as tf:
            for m in tf:
                base = os.path.basename(m.name)
                if m.isfile() and base.endswith(".mp3"):
                    break
                if not m.isfile() or base[:-4] not in VALID or base[-4:] != ".tsv":
                    continue
                head, rows = rows_of(tf.extractfile(m))
                ci, pi = head.index("client_id"), head.index("path")
                for r in rows:
                    if r is None:
                        raise SystemExit("malformed row in an older subset")
                    clips[clip_key(r[pi])] = CV.sid(r[ci])
                    n += 1
        if not n:
            raise SystemExit(f"{ds}: no table before the clips")
        shutil.rmtree(tmp, ignore_errors=True)
    return clips, set(clips.values())


def known_ids():
    """Hashed ids of every Common Voice speaker list: the roster and the locked and dev lists (private: data/private_files.py)."""
    with open(
        os.path.join(REPO, "data/splits/rosters_commonvoice.tsv"), encoding="utf-8"
    ) as f:
        out = {l.split("\t")[1] for l in f if l.startswith("commonvoice\t")}
    folder = os.path.join(REPO, "bench/real")
    lists = [n for n in sorted(os.listdir(folder)) if n.endswith("_commonvoice.json")]
    if not lists:
        raise FileNotFoundError("a *_commonvoice.json list; run data/private_files.py")
    for n in lists:
        with open(os.path.join(folder, n), encoding="utf-8") as f:
            out |= set(re.findall(r"\b[0-9a-f]{16}\b", f.read()))
    return out


def run(a):
    os.makedirs(a.work, exist_ok=True)
    clips, ids = older([x for x in a.older.split(",") if x], a.work)
    print("older subsets read", flush=True)
    sv = Survey(clips)
    meta = S.metadata(a.slug)
    raw = CV.ReleaseStream(S.M.REPO, a.slug, os.path.join(a.work, "parts"))
    t0 = time.time()
    where = scan(raw, a.tables.split(","), sv.add_table)
    where["seconds"] = round(time.time() - t0)
    where["archive bytes"] = int(meta["sizeBytes"])
    shutil.rmtree(a.work, ignore_errors=True)
    doc = {"dataset": meta["name"], "archive": where, **report(sv, ids, known_ids())}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=1)
    print(json.dumps(doc, indent=1))


def main(argv=None):
    ap = argparse.ArgumentParser()
    for k in ("--slug", "--older", "--work", "--out"):
        ap.add_argument(k, required=True)
    ap.add_argument("--tables", default=WANTED)
    a = ap.parse_args(argv)
    try:
        run(a)
    except Exception as e:  # the message could quote a table row
        at = traceback.extract_tb(e.__traceback__)[-1]
        where = f"{os.path.basename(at.filename)}:{at.lineno}"
        raise SystemExit(f"survey failed: {type(e).__name__} at {where}") from None


if __name__ == "__main__":
    main()
