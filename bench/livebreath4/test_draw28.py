"""Synthetic tests of draw28.py and embed28.py (no network, no real data): python3 bench/livebreath4/test_draw28.py"""

import contextlib, io, os, sys, tarfile, tempfile, unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import draw28 as D  # noqa: E402
import embed28 as E  # noqa: E402

HEAD = ["client_id", "path", "sentence", "gender"]
F, M = "female_feminine", "male_masculine"


def speaker(c, first, n, gender):
    return [
        [c, f"common_voice_en_{first + k}.mp3", f"say {k}", gender] for k in range(n)
    ]


def table():
    rows = []
    for i in range(150):
        rows += speaker(f"f{i}", i * 10**6, 22, F)
        rows += speaker(f"m{i}", (200 + i) * 10**6, 22, M)
    rows += speaker("old", 400 * 10**6, 30, F)
    rows += speaker("renamed", 401 * 10**6, 30, F)
    rows += speaker("short", 402 * 10**6, 19, F) + speaker("short", 403 * 10**6, 19, F)
    rows += speaker("mixed", 404 * 10**6, 15, F) + speaker("mixed", 405 * 10**6, 15, "")
    return rows


def archive(rows, extra=()):
    b = io.BytesIO()
    body = "\n".join("\t".join(r) for r in [HEAD, *rows]).encode() + b"\n"
    files = [("train.tsv", body), ("validated.tsv", body)]
    files += [("clips/" + r[1], r[1].encode()) for r in rows] + list(extra)
    with tarfile.open(fileobj=b, mode="w:gz") as tf:
        for name, data in files:
            i = tarfile.TarInfo("cv/en/" + name)
            i.size = len(data)
            tf.addfile(i, io.BytesIO(data))
    b.seek(0)
    return b


class Draw(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        clips = {D.V.clip_key("common_voice_en_401000003.mp3"): "x"}
        self.earlier = {D.CV.sid("old")}
        with contextlib.redirect_stdout(io.StringIO()):
            self.cand, self.tars, self.counts = D.scan(
                archive(table()), self.tmp.name, set(self.earlier), clips, self.earlier
            )

    def test_who_is_drawn(self):
        ids = {c[0] for c in self.cand}
        for c in ("old", "renamed", "short", "mixed"):
            self.assertNotIn(D.CV.sid(c), ids)
        n = {(s, p): 0 for s in "FM" for p in ("explore", "confirm")}
        for _, sex, split, _ in self.cand:
            n[sex, split] += 1
        self.assertEqual(set(n.values()), {D.N_EXPLORE, D.N_CONFIRM})
        self.assertEqual(len(ids), len(self.cand))
        self.assertEqual(self.counts["old speakers"], 2)
        self.assertEqual(self.counts["clips not found"], 0)

    def test_archives(self):
        names = [os.path.basename(t) for t in self.tars]
        embed = [f"embed_{x}.tar" for x in ("confirm", "earlier", "explore")]
        self.assertEqual(names, ["confirm.tar", *embed, "explore.tar"])
        who = {}
        for t in self.tars:
            with tarfile.open(t) as tf:
                idx = tf.extractfile("index.tsv").read().decode().splitlines()
                rows = [l.split("\t") for l in idx]
                per = D.N_EMBED if "embed" in t else D.N_CLIPS
                who[os.path.basename(t)] = {r[0] for r in rows}
                self.assertEqual(len(rows), per * len({r[0] for r in rows}))
                if t.endswith("/explore.tar"):  # session order, own sentence
                    s = [r for r in rows if r[0] == rows[0][0]]
                    self.assertEqual([r[3] for r in s], [f"say {k}" for k in range(20)])
                    nums = [int(tf.extractfile(r[2]).read()[16:-4]) for r in s]
                    self.assertEqual(nums, sorted(nums))
        self.assertFalse(who["explore.tar"] & who["confirm.tar"])
        self.assertEqual(who["embed_earlier.tar"], self.earlier)

    def test_longest_session(self):
        p = [
            f"common_voice_en_{n}.mp3" for n in [*range(20), *range(10**6, 10**6 + 25)]
        ]
        self.assertEqual(D.best_session(p)[0], "common_voice_en_1000000.mp3")
        self.assertIsNone(D.best_session(p[:19]))

    def test_lock(self):
        ex = [c[0] for c in self.cand if c[1:3] == ("F", "explore")]
        co = sorted(
            (c for c in self.cand if c[1:3] == ("F", "confirm")), key=lambda c: c[3]
        )
        co = [c[0] for c in co]
        pairs = [(ex[0], co[0]), (co[2], co[1]), ("earlier", co[5]), (co[5], co[6])]
        rows, counts = D.lock(self.cand, pairs)
        kept = {r[0] for r in rows}
        self.assertTrue({ex[0], co[1]} - kept <= {ex[0]})
        self.assertFalse({co[0], co[2], co[5], co[6]} & kept)
        self.assertIn(co[1], kept)
        self.assertEqual(len(rows), 2 * sum(D.KEEP.values()))
        self.assertEqual(counts["F confirm dropped by the check"], 4)


class Embed(unittest.TestCase):
    def test_pairs_need_a_new_speaker(self):
        a, b = np.array([1.0, 0, 0]), np.array([0, 1.0, 0])
        near = E.unit(np.array([1.0, 0.5, 0]))
        m = {"a": a, "b": b, "c": near, "d": a, "e": a}
        self.assertEqual(
            E.same_voice(m, {"a", "b"}), [["a", "c"], ["a", "d"], ["a", "e"]]
        )


if __name__ == "__main__":
    unittest.main()
