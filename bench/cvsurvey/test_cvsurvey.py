"""Synthetic tests of cv_store.py and cv_survey.py (no network, no real data): python3 -I bench/cvsurvey/test_cvsurvey.py"""

import contextlib, hashlib, io, json, os, sys, tarfile, tempfile, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv_store as S  # noqa: E402
import cv_survey as V  # noqa: E402

DATA = os.urandom(2500)
PART = 1000
META = {"sizeBytes": len(DATA), "checksum": hashlib.sha256(DATA).hexdigest()}
HEAD = ["client_id", "path", "sentence", "age", "gender", "accents"]


def quiet():
    return contextlib.redirect_stdout(io.StringIO())


class FakeRelease:
    tag = "x"

    def __init__(self, private=True):
        self.files, self.private, self.there = {}, private, False

    def require_private(self):
        if not self.private:
            raise SystemExit("not private")

    def exists(self):
        return self.there

    def create(self):
        self.there = True

    def assets(self):
        return {
            n: (len(b), hashlib.sha256(b).hexdigest()) for n, b in self.files.items()
        }

    def upload(self, path):
        self.require_private()
        with open(path, "rb") as f:
            self.files[os.path.basename(path)] = f.read()

    def download(self, name, folder):
        p = os.path.join(folder, name)
        with open(p, "wb") as f:
            f.write(self.files[name])
        return p

    text = S.Release.text

    def delete(self, name):
        del self.files[name]


class Store(unittest.TestCase):
    def go(self, rel, data=DATA, budget=1e9, clock=lambda: 0.0):
        starts = []

        def opener(pos):
            starts.append(pos)
            f = io.BytesIO(data)
            f.seek(pos)
            return f

        with tempfile.TemporaryDirectory() as d, quiet():
            r = S.store(rel, META, d, opener, budget, PART, clock)
            self.assertFalse([n for n in os.listdir(d) if ".part-" in n])
        return r, starts

    def test_whole_then_skip(self):
        rel = FakeRelease()
        self.assertEqual(self.go(rel), ("stored", [0]))
        parts = sorted(n for n in rel.files if ".part-" in n)
        self.assertEqual(b"".join(rel.files[n] for n in parts), DATA)
        self.assertEqual(set(rel.files) - set(parts), {S.SUMS})
        self.assertEqual(self.go(rel), ("complete", []))
        with tempfile.TemporaryDirectory() as d, quiet():
            S.verify(rel, META, d)
            rel.files[parts[1]] = b"0" * PART
            self.assertRaises(SystemExit, S.verify, rel, META, d)

    def test_stop_and_resume(self):
        rel, t = FakeRelease(), iter(range(100))
        r, _ = self.go(rel, budget=2, clock=lambda: next(t))
        self.assertEqual(r, "stopped")
        self.assertNotIn(S.SUMS, rel.files)
        n = sum(".part-" in x for x in rel.files)
        self.assertGreater(n, 0)
        self.assertEqual(self.go(rel), ("stored", [n * PART]))

    def test_part_uploaded_but_not_listed_is_fetched_again(self):
        rel = FakeRelease()
        rel.files[S.part_name("x", 0)] = DATA[:PART]
        self.assertEqual(self.go(rel), ("stored", [0]))

    def test_wrong_archive_is_not_marked_complete(self):
        rel = FakeRelease()
        self.assertRaises(SystemExit, self.go, rel, bytes(len(DATA)))
        self.assertNotIn(S.SUMS, rel.files)

    def test_stalled_gh_is_tried_again(self):
        ok = S.subprocess.CompletedProcess([], 0, b"done", b"")
        stall = S.subprocess.TimeoutExpired("gh", 1)
        with mock.patch.object(S.subprocess, "run", side_effect=[stall, ok]), quiet():
            self.assertEqual(S.Release("x").gh("release", "upload"), b"done")
        with (
            mock.patch.object(S.subprocess, "run", side_effect=[stall] * 6),
            quiet(),
            self.assertRaises(SystemExit),
        ):
            S.Release("x").gh("release", "upload")

    def test_public_repository_gets_nothing(self):
        rel = FakeRelease(private=False)
        self.assertRaises(SystemExit, self.go, rel)
        self.assertEqual(rel.files, {})


class Response(io.BytesIO):
    def __init__(self, data, status):
        super().__init__(data)
        self.status = status


class Stream(unittest.TestCase):
    def fetch(self, status, start, cut=None):
        opened = []

        def fake(req, timeout=0):
            pos = int(req.headers["Range"].split("=")[1].rstrip("-"))
            opened.append(pos)
            return Response(DATA[pos:cut] if len(opened) == 1 else DATA[pos:], status)

        out = b""
        with (
            mock.patch.object(S.urllib.request, "urlopen", fake),
            mock.patch.object(S.M.time, "sleep"),
            quiet(),
        ):
            s = S.RangeStream("http://x", len(DATA), start)
            while start + len(out) < len(DATA):
                out += s.read(300)
        return out, opened

    def test_range_and_early_end(self):
        self.assertEqual(self.fetch(206, 0), (DATA, [0]))
        self.assertEqual(self.fetch(206, 700), (DATA[700:], [700]))
        self.assertEqual(self.fetch(206, 700, 1300), (DATA[700:], [700, 1300]))

    def test_ignored_range_stops(self):
        self.assertRaises(SystemExit, self.fetch, 200, 700)


def tsv(head, rows):
    return "\n".join("\t".join(r) for r in [head, *rows]).encode() + b"\n"


def archive(members):
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode="w:gz") as tf:
        for name, data in members:
            i = tarfile.TarInfo("cv/en/" + name)
            i.size = len(data)
            tf.addfile(i, io.BytesIO(data))
    b.seek(0)
    return b


def speaker(c, first, n, gender, accent="United States English"):
    return [
        [c, f"common_voice_en_{first + k}.mp3", 'say "it', "twenties", gender, accent]
        for k in range(n)
    ]


class SurveyTest(unittest.TestCase):
    def setUp(self):
        rows = []
        for i in range(30):  # 30 new women with 20 clips, 12 new men with 10
            rows += speaker(f"f{i}", i * 10**6, 20, "female_feminine")
        for i in range(12):
            rows += speaker(f"m{i}", (100 + i) * 10**6, 10, "male_masculine")
        rows += speaker("old-id", 200 * 10**6, 40, "female_feminine")
        rows += speaker("renamed", 201 * 10**6, 40, "female_feminine")
        for i in range(3):
            rows += speaker(f"t{i}", (300 + i) * 10**6, 5, "transgender", "SECRET text")
        rows += speaker("mix", 400 * 10**6, 1, "female_feminine")
        rows += speaker("mix", 401 * 10**6, 1, "")
        self.old_clips = {
            V.clip_key("common_voice_en_201000000.mp3"): V.CV.sid("before")
        }
        dur = [[r[1], "3600"] for r in rows]
        self.members = [
            ("clips/a.mp3", b"zz"),
            ("other.tsv", tsv(HEAD, speaker("f0", 500 * 10**6, 1, ""))),
            ("validated.tsv", tsv(HEAD, rows)),
            ("clip_durations.tsv", tsv(["clip", "duration[ms]"], dur)),
            ("clips/b.mp3", b"zz"),
            ("late.tsv", b"x\n"),
        ]

    def survey(self):
        sv = V.Survey(self.old_clips)
        wanted = ["validated", "other", "clip_durations"]
        where = V.scan(archive(self.members), wanted, sv.add_table)
        old = V.CV.sid("old-id")
        return where, V.report(sv, {old, V.CV.sid("before")}, {old})

    def test_scan_stops_after_the_tables(self):
        where, _ = self.survey()
        self.assertEqual(
            [(t["table"], t["clips before"]) for t in where["tables in order"]],
            [("other.tsv", 1), ("validated.tsv", 1), ("clip_durations.tsv", 1)],
        )
        self.assertEqual(where["not found"], [])

    def test_counts(self):
        _, d = self.survey()
        g = d["new: by usable gender label"]
        self.assertEqual((g["F"]["speakers"], g["F"]["valid>=20"]), (30, 30))
        self.assertEqual((g["M"]["valid>=10"], g["M"]["valid>=20"]), (10, "<10"))
        self.assertEqual(g["label changes"]["speakers"], "<10")
        self.assertEqual(g["other declared"]["valid clips"], "<10 speakers")
        self.assertEqual(d["old speakers here"]["by clip name only"], "<10")
        s = d["new, F or M: sessions"]
        self.assertEqual(s["F"]["a session of >=20 valid clips"], 30)
        self.assertEqual(d["malformed rows"], 0)

    def test_sessions_match_the_adapter(self):
        nums = [1, 2, 50002, 100003, 100004]
        paths = [f"common_voice_en_{n}.mp3" for n in nums]
        want = [len(s) for s in V.SESS.split_sessions(paths)]
        self.assertEqual(V.sessions(nums), want)

    def test_nothing_individual_in_the_output(self):
        _, d = self.survey()
        text = json.dumps(d)
        for bad in ("SECRET", "common_voice_en", "old-id", V.CV.sid("old-id"), "say "):
            self.assertNotIn(bad, text)

    def test_rounding(self):
        got = [V.r10(n) for n in (0, 9, 10, 14, 15, 104)]
        self.assertEqual(got, ["<10", "<10", 10, 10, 20, 100])
        self.assertIsNone(V.share(95, 100)["percent"])

    def test_unexpected_error_hides_the_message(self):
        with (
            mock.patch.object(V, "run", side_effect=ValueError("SECRET row")),
            self.assertRaises(SystemExit) as e,
        ):
            V.main("--slug s --older o --work w --out x".split())
        self.assertNotIn("SECRET", str(e.exception))

    def test_known_lists_are_hashed_ids(self):
        made_up = ["%016x" % (0xABCDEF0123456789 + i) for i in range(3)]
        with tempfile.TemporaryDirectory() as d, mock.patch.object(V, "REPO", d):
            with self.assertRaises(FileNotFoundError):  # never an empty list
                os.makedirs(f"{d}/data/splits")
                V.known_ids()
            os.makedirs(f"{d}/bench/real")
            with open(f"{d}/data/splits/rosters_commonvoice.tsv", "w") as f:
                f.write("corpus\tspeaker\tlabel\n")
                f.writelines(f"commonvoice\t{i}\tF\n" for i in made_up[:2])
            with open(f"{d}/bench/real/x_commonvoice.json", "w") as f:
                json.dump({"sex": {made_up[2]: "M"}}, f)
            self.assertEqual(V.known_ids(), set(made_up))
        if os.path.exists(os.path.join(V.REPO, "data/splits/rosters_commonvoice.tsv")):
            self.assertGreater(len(V.known_ids()), 6000)  # a private run


if __name__ == "__main__":
    unittest.main()
