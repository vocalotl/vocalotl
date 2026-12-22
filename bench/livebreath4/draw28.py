#!/usr/bin/env python3
"""Fresh Common Voice 28.0 speakers of the live breathiness round 4: draw and extraction in one pass over the private copy, then the lock.

  draw28.py extract --work DIR --earlier LIST.txt [--earlier ...]     env: GH_TOKEN (vocalotl-data). Uploads to the private release REL
  draw28.py lock CANDIDATES.tsv PAIRS.json OUT.tsv                    after the speaker-embedding check (embed28.py)

A new reader: crates/pipeline/adapters/commonvoice.py reads train, dev, test and validated together, which counts a clip twice on 28.0,
and is pinned; this one reads validated.tsv only. Rule (docs/research/datasets.md, "Common Voice Scripted Speech 28.0"):
  - new: neither the id nor any clip name is in a 26.0 subset, nor the id in a committed Common Voice list;
  - the same label, female_feminine or male_masculine, on every validated clip;
  - a session (sessions.py: clip numbers at most 50,000 apart) of at least N_CLIPS validated clips; its first N_CLIPS in clip-number order,
    from the longest such session (the earliest of equals);
  - per sex, ordered by sha256("SEED:<hashed id>"): N_EXPLORE explore candidates, then N_CONFIRM confirm candidates.
Candidates are more than needed: lock drops every speaker the embedding check pairs with another one and keeps the first KEEP of each split.
Archives (tar, one folder per hashed id, clips numbered in session order; index.tsv: speaker, sex, file, sentence):
  explore.tar, confirm.tar: the N_CLIPS clips; embed_explore.tar, embed_confirm.tar, embed_earlier.tar: 4 clips per speaker by smallest
  sha256 of the clip name, for the embedding check only (embed_earlier: the speakers of the earlier live breathiness studies).
Prints counts only (under 10 as "<10"); an unexpected error prints its type and line, never a table row."""

import argparse, collections, hashlib, io, json, os, sys, tarfile, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, "../..")
sys.path[:0] = [
    os.path.join(HERE, "../cvsurvey"),
    os.path.join(REPO, "crates/pipeline/adapters"),
]
import commonvoice as CV  # noqa: E402
import cv_store as S  # noqa: E402
import cv_survey as V  # noqa: E402
import sessions as SESS  # noqa: E402

SLUG = "common-voice-scripted-speech-28-0-englis-3810486b"
OLDER = [
    f"common-voice-scripted-speech-26-0-{x}"
    for x in (
        "americ-079c33be americ-34c3c133 britis-0fe481c3 south-9d6029b6 austra-c6a1c1a1 scotti-2e8071cc irish-857fe3eb "
        "malays-80cb1833 southe-d50b474b"
    ).split()
]
REL = "cv-livebreath4"
SEED = "20261222:livebreath4"
N_CLIPS, N_EMBED = 20, 4
N_EXPLORE, N_CONFIRM = 46, 96  # candidates per sex
KEEP = {"explore": 40, "confirm": 80}  # speakers per sex after the check


def order(sid):
    return hashlib.sha256(f"{SEED}:{sid}".encode()).hexdigest()


def by_client(f):
    """{client id: (labels, {clip name: sentence})} of validated.tsv (a binary file)."""
    head, rows = V.rows_of(f)
    ci, pi, si, gi = (
        head.index(c) for c in ("client_id", "path", "sentence", "gender")
    )
    out, bad = {}, 0
    for r in rows:
        if r is None:
            bad += 1
            continue
        s = out.setdefault(r[ci], (set(), {}))
        s[0].add(r[gi].strip())
        s[1][os.path.basename(r[pi])] = r[si]
    return out, bad


def best_session(names):
    """The first N_CLIPS clips of the longest session with at least N_CLIPS (the earliest of equals), or None."""
    ses = [s for s in SESS.split_sessions(names) if len(s) >= N_CLIPS]
    return [p for _, p in max(ses, key=len)[:N_CLIPS]] if ses else None


def embed_clips(names):
    return sorted(names, key=CV.clip_key)[:N_EMBED]


def plan(clients, old_ids, old_clips, earlier):
    """-> candidates [(sid, sex, split, rank)], {clip name: [(archive, sid, file name, sex, sentence)]}, counts."""
    counts, pools = collections.Counter(), {"F": [], "M": []}
    want = collections.defaultdict(list)

    def add(archive, sid, sex, names, clips):
        for j, p in enumerate(names):
            want[p].append((archive, sid, f"{j:02d}.mp3", sex, clips[p]))

    for cid, (labels, clips) in clients.items():
        sid = CV.sid(cid)
        if sid in earlier:
            counts["earlier live speakers found"] += 1
            add("embed_earlier", sid, "-", embed_clips(clips), clips)
        if sid in old_ids or any(V.clip_key(p) in old_clips for p in clips):
            counts["old speakers"] += 1
            continue
        sex = V.label_group(labels) if len(labels) == 1 else ""
        if sex not in pools:
            continue
        counts[f"{sex}: new, steady label"] += 1
        names = best_session(clips)
        if names:
            counts[f"{sex}: with a session of {N_CLIPS}"] += 1
            pools[sex].append((order(sid), sid, names, clips))
    cand = []
    for sex, pool in pools.items():
        pool.sort(key=lambda r: r[:2])
        for k, (_, sid, names, clips) in enumerate(pool[: N_EXPLORE + N_CONFIRM]):
            split = "explore" if k < N_EXPLORE else "confirm"
            cand.append((sid, sex, split, k))
            counts[f"{sex}: {split} candidates"] += 1
            add(split, sid, sex, names, clips)
            add(f"embed_{split}", sid, sex, embed_clips(clips), clips)
    return cand, want, counts


class Archives:
    """The tar files being written, with their index."""

    def __init__(self, work):
        self.work, self.tars = work, {}
        self.index = collections.defaultdict(list)

    def add(self, archive, name, data):
        if archive not in self.tars:
            self.tars[archive] = tarfile.open(
                os.path.join(self.work, archive + ".tar"), "w"
            )
        i = tarfile.TarInfo(name)
        i.size = len(data)
        self.tars[archive].addfile(i, io.BytesIO(data))

    def clip(self, dest, data):
        archive, sid, name, sex, sentence = dest
        self.add(archive, f"{sid}/{name}", data)
        self.index[archive].append((sid, sex, f"{sid}/{name}", sentence))

    def close(self):
        for a in list(self.tars):
            rows = "".join("\t".join(r) + "\n" for r in sorted(self.index[a]))
            self.add(a, "index.tsv", rows.encode())
            self.tars[a].close()
        return [os.path.join(self.work, a + ".tar") for a in sorted(self.tars)]


def scan(raw, work, old_ids, old_clips, earlier):
    """One pass over the archive: validated.tsv (before the first clip), then the wanted clips; stops when all are read."""
    cand = want = None
    counts, out = collections.Counter(), Archives(work)
    with tarfile.open(fileobj=io.BufferedReader(raw, 1 << 20), mode="r|gz") as tf:
        for m in tf:
            tf.members = []  # tarfile keeps every header
            base = os.path.basename(m.name)
            if m.isfile() and base == "validated.tsv":
                clients, counts["malformed rows"] = by_client(tf.extractfile(m))
                cand, want, c = plan(clients, old_ids, old_clips, earlier)
                counts.update(c)
                del clients
                print("table read; clips wanted:", len(want), flush=True)
            elif m.isfile() and base.endswith(".mp3"):
                if want is None:
                    raise SystemExit("a clip before validated.tsv")
                if base in want:
                    data = tf.extractfile(m).read()
                    for dest in want.pop(base):
                        out.clip(dest, data)
                    if not want:
                        break
    counts["clips not found"] = len(want)
    return cand, out.close(), counts


def read_ids(paths):
    out = set()
    for p in paths:
        with open(p, encoding="utf-8") as f:
            out |= {l.split("\t")[0].strip() for l in f if l.strip()}
    if not out or any(len(x) != 16 for x in out):
        raise SystemExit("earlier lists: expected hashed ids of 16 characters")
    return out


def extract(a):
    os.makedirs(a.work, exist_ok=True)
    rel = S.Release(REL)
    rel.require_private()
    if rel.exists() and "candidates.tsv" in rel.assets():
        raise SystemExit("the draw exists already; it is made once")
    old_clips, old_ids = V.older(OLDER, a.work)
    old_ids |= V.known_ids()
    print("older subsets read", flush=True)
    raw = CV.ReleaseStream(S.M.REPO, SLUG, os.path.join(a.work, "parts"))
    cand, tars, counts = scan(raw, a.work, old_ids, old_clips, read_ids(a.earlier))
    print(json.dumps({k: v if v == 0 else V.r10(v) for k, v in sorted(counts.items())}))
    if counts["clips not found"]:
        raise SystemExit("some listed clips are not in the archive")
    if not rel.exists():
        notes = "Live breathiness round 4: Common Voice 28.0 clips (explore and confirm in separate archives). Private, own use only; do not redistribute."
        rel.gh(
            "release", "create", REL, "-R", rel.repo, "--title", REL, "--notes", notes
        )
    p = os.path.join(a.work, "candidates.tsv")
    S.write(p, "".join("\t".join(map(str, r)) + "\n" for r in sorted(cand)))
    for t in [*tars, p]:  # the list last: with it the draw is complete
        rel.upload(t)
        h = hashlib.sha256()
        S.hash_file(t, h)
        if rel.assets()[os.path.basename(t)][1] not in ("", h.hexdigest()):
            raise SystemExit("an asset was not stored correctly")
        print("stored", os.path.basename(t), os.path.getsize(t), "bytes")


def lock(cand, pairs):
    """cand: [(sid, sex, split, rank)]; pairs: [(sid, sid)] the check calls the same voice. -> the locked rows, counts.
    A pair costs the confirm speaker; within a split the later-ranked one; against an earlier study the new speaker."""
    info = {c[0]: (c[2] == "confirm", c[3], c[1]) for c in cand}
    gone = set()
    for a, b in pairs:
        gone.add(max((x for x in (a, b) if x in info), key=lambda x: info[x]))
    for a, b in pairs:  # neither side of a pair may stay together with the other
        assert not {a, b} <= info.keys() - gone
    out, counts = [], collections.Counter()
    for split, n in KEEP.items():
        for sex in ("F", "M"):
            left = sorted(
                (c for c in cand if c[1:3] == (sex, split) and c[0] not in gone),
                key=lambda c: c[3],
            )
            counts[f"{sex} {split} dropped by the check"] = sum(
                c[1:3] == (sex, split) and c[0] in gone for c in cand
            )
            counts[f"{sex} {split} kept"] = len(left[:n])
            out += left[:n]
    return sorted(out), counts


def main(argv=None):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="mode", required=True)
    x = sub.add_parser("extract")
    x.add_argument("--work", required=True)
    x.add_argument("--earlier", action="append", required=True)
    k = sub.add_parser("lock")
    for n in ("candidates", "pairs", "out"):
        k.add_argument(n)
    a = ap.parse_args(argv)
    try:
        if a.mode == "extract":
            extract(a)
            return
        with open(a.candidates, encoding="utf-8") as f:
            cand = [l.rstrip("\n").split("\t") for l in f]
        cand = [(s, x, sp, int(r)) for s, x, sp, r in cand]
        with open(a.pairs, encoding="utf-8") as f:
            pairs = json.load(f)["pairs"]
        rows, counts = lock(cand, pairs)
        S.write(a.out, "".join("\t".join(map(str, r)) + "\n" for r in rows))
        print(json.dumps({k: v if v == 0 else V.r10(v) for k, v in counts.items()}))
    except Exception as e:  # the message could quote a table row
        at = traceback.extract_tb(e.__traceback__)[-1]
        where = f"{os.path.basename(at.filename)}:{at.lineno}"
        raise SystemExit(f"failed: {type(e).__name__} at {where}") from None


if __name__ == "__main__":
    main()
