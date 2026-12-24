#!/usr/bin/env python3
"""Common Voice speaker files are private (vocalotl/vocalotl-data): fails when one is in the public tree again, by name or by content, when a
file holds speaker ids or same-voice groups, or when a workflow could publish one. Prints file names only.
Run in a git checkout: python3 -I data/validation/tests/test_private_files.py
In a private run (data/private_files.py restore first) the ids are also compared with the real ones."""

import glob, gzip, json, os, re, subprocess, sys, tempfile, unittest

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../..")
NAME = re.compile(r"(groups_commonvoice|cv_validation)[^/]*\.(json|jsonl|tsv|csv|txt|log|gz)$")
sys.path.insert(0, os.path.join(ROOT, "data"))
import private_files as F  # noqa: E402

ROSTER = "data/splits/rosters_commonvoice.tsv"
HEX = re.compile(rb"(?<![0-9a-f])[0-9a-f]{16}(?![0-9a-f])")
# 16 digits that look like a speaker id: with a letter, and not the tail of a decimal number ("...123e-05")
ID = re.compile(rb"(?<![0-9A-Za-z])(?!\d+e(?![0-9A-Za-z]))(?=\d*[a-f])[0-9a-f]{16}(?![0-9A-Za-z])")
OTHER = {  # what else has 16 such digits, and how many: ids of other corpora, made-up ids, file hashes
    "bench/livetrack/round2.json": 140,
    "bench/m3/saa_frozen_list.json": 2970,
    "bench/m3/test_embed.py": 2,
    "bench/test_m3b_report.py": 1,
    "crates/pipeline/adapters/sessions.py": 1,
    "crates/pipeline/adapters/test_sessions.py": 2,
    "docs/research/live-pitch-round5-results.md": 1,
    **{f"bench/m3/results/locked/{n}.txt": 1 for n in ("test1_locked_fold", "test2_ears", "test3_saa", "test4_perception")},
}
FEW = 20  # a short list, line or record with two or more speakers is a pair or a group; a long flat list is a speaker list


def finder(known):
    """ids(text) -> the Common Voice speakers named in a string."""

    def ids(s):
        s = s.encode() if isinstance(s, str) else s
        out = {m for m in HEX.findall(s) if m in known}
        return out | set(re.findall(rb"cv_[0-9a-f]{16}|commonvoice/[0-9a-z_]+", s))

    return ids


def linked(o, ids):
    """True when a JSON value ties two Common Voice speakers together, or gives one a group."""
    if isinstance(o, dict):
        if any(k.startswith("pairs_at") and v for k, v in o.items()):
            return True
        named = set().union(*(ids(v) for v in o.values() if isinstance(v, str)), set())
        if len(named) > 1 or (named and "group" in o):
            return True
        for k, v in o.items():
            if len(o) > 1 and k == "groups" and isinstance(v, list) and ids(json.dumps(v)):
                return True
            if ids(k) and (ids(json.dumps(v)) - ids(k)):
                return True
        return any(linked(v, ids) for v in o.values())
    if isinstance(o, list):
        if len(o) <= FEW and len(set().union(*(ids(v) for v in o if isinstance(v, str)), set())) > 1:
            return True
        return any(linked(v, ids) for v in o)
    return False


def bad(path, data, ids):
    """Why a file may not be public, or None."""
    if NAME.search(path):
        return "a private file's name"
    if not ID.search(data) and b"commonvoice/" not in data or not ids(data):
        return None
    text = data.decode("utf-8", "replace")
    if path.endswith(".json"):
        return "Common Voice pairs or groups" if linked(json.loads(text), ids) else None
    for line in text.splitlines():
        if len(ids(line)) > 1:
            return "Common Voice pairs or groups"
        if path.endswith(".jsonl") and ids(line) and linked(json.loads(line), ids):
            return "Common Voice pairs or groups"
    return None


def tracked():
    out = subprocess.run(["git", "-C", ROOT, "ls-files", "-z"], check=True, capture_output=True).stdout
    return [p for p in out.decode().split("\0") if p and os.path.isfile(os.path.join(ROOT, p))]


def read(p):
    with open(os.path.join(ROOT, p), "rb") as f:
        data = f.read()
    return gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data


def foreign(path, data):
    """True when a file holds more id-like words than it is known to."""
    return len(set(ID.findall(data))) > OTHER.get(path, 0) or bool(re.search(rb"(?<![0-9A-Za-z])cv_[0-9a-f]{16}", data))


def published(text):
    """What a workflow uploads or caches: the paths of each such step."""
    steps = re.split(r"\n\s*- ", text)
    return [s[s.index("path:") + 5 :] for s in steps if re.search(r"uses: actions/(upload-artifact|cache|upload-pages-artifact)", s) and "path:" in s]


class PrivateFiles(unittest.TestCase):
    def test_public_tree(self):
        try:
            known = set(HEX.findall(read(ROSTER)))  # a private run
        except FileNotFoundError:
            known = set()
        here = os.path.relpath(os.path.abspath(__file__), os.path.abspath(ROOT))
        found = []
        for p in tracked():
            data = read(p)
            if known & set(HEX.findall(data)):
                found.append(f"{p}: a Common Voice speaker id")
            if p == here:
                continue
            if foreign(p, data):
                found.append(f"{p}: 16 hex digits that look like a speaker id (write a hash with 12 or 64)")
            why = bad(p, data, finder(known if p in OTHER else known | set(ID.findall(data))))
            if why:
                found.append(f"{p}: {why}")
        self.assertEqual(found, [])

    def test_the_private_files_stay_out(self):
        out = subprocess.run(["git", "-C", ROOT, "ls-files", "-s"], check=True, capture_output=True, text=True).stdout
        blobs = {line.split()[1] for line in out.splitlines()}
        paths = {line.split("\t", 1)[1] for line in out.splitlines()}
        for e in F.listed():
            self.assertNotIn(e["path"], paths)
            self.assertNotIn(e["git_blob"], blobs, e["path"] + " under another name")
            p = subprocess.run(["git", "-C", ROOT, "check-ignore", "-q", "--no-index", e["path"]])
            self.assertEqual(p.returncode, 0, e["path"] + " is not in .gitignore")

    def test_frozen_pins_are_those_of_the_list(self):
        pins = json.loads(read("bench/m3/FROZEN.json"))["inputs"]
        split = {e["path"]: e["sha256"] for e in F.listed()}["data/splits/m3_speakers_commonvoice.json"]
        self.assertEqual(pins["splits/m3_speakers_commonvoice.json"], split)

    def test_no_workflow_publishes_them(self):
        self.assertNotIn(b"upload-artifact", read(".github/workflows/cv-validate.yml"))
        names = [os.path.basename(e["path"]) for e in F.listed()]
        folders = {os.path.dirname(e["path"]) for e in F.listed()} | {"data", "bench", "."}
        for p in glob.glob(os.path.join(ROOT, ".github/workflows/*.yml")):
            with open(p, encoding="utf-8") as f:
                text = f.read()
            for block in published(text):
                self.assertFalse([n for n in names if n in block], os.path.basename(p))
                if "private_files.py restore" in text:
                    words = {re.sub(r"^\./(?=.)|/?\**$", "", w.strip("\"'")) for w in block.split()}
                    self.assertFalse(words & folders, os.path.basename(p))

    def test_restore(self):
        good = {"data/a.json": b"{}", "data/b.jsonl": b"[]"}
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(d + "/data")
            with open(d + "/data/private_files.json", "w") as f:
                json.dump({"files": [F.entry(p, b) for p, b in good.items()]}, f)
            with self.assertRaises(SystemExit):
                F.restore(d, lambda p: b"{}")
            self.assertEqual(os.listdir(d + "/data"), ["private_files.json"])
            F.restore(d, good.get)
            self.assertEqual(os.stat(d + "/data/a.json").st_mode & 0o777, 0o600)
            self.assertTrue(F.check(d))
            with open(d + "/data/a.json", "w") as f:
                f.write("[]")
            self.assertFalse(F.check(d))

    def test_made_up_files(self):
        a, b, c = ("%016x" % (0xABCDEF0123456789 + i) for i in range(3))
        ids = finder({x.encode() for x in (a, b, c)})
        why = lambda path, o: bad(path, (o if isinstance(o, str) else json.dumps(o)).encode(), ids)
        cv = lambda x: "commonvoice/" + x
        for name in ("data/validation/groups_commonvoice.json", "x/cv_validation.json", "cv_validation.r1.json"):
            self.assertTrue(why(name, {}), name)
        for o in (
            {"groups": [[cv(a), cv(b)]]},
            {"groups": [[cv("zz1"), cv("zz2")]]},  # speakers outside the roster
            {"schema": "vocalotl-groups/1", "groups": [{"members": [a]}]},
            {"pairs_at_0.758": [[a, b, 0.8]]},
            [[a, b, 0.8]],
            [{"x": a, "y": b}],
            {a: b},
            {a: [b, c]},
            {"speakers": [{"speaker": a, "group": 3}]},
            {"same": ["cv_" + a, "cv_" + b]},
        ):
            self.assertTrue(why("x.json", o), o)
        self.assertTrue(why("x.tsv", f"{a}\t{b}\t0.8\n"))
        self.assertTrue(why("x.md", f"{a} and {b}"))
        self.assertTrue(why("x.jsonl", json.dumps({"speaker": a, "group": 1})))
        many = [cv("%016x" % i) for i in range(FEW + 1)]
        for o in ({"speakers": many}, {"speakers": [{"speaker": a}, {"speaker": b}]}, {"sex": {a: "F", b: "M"}}, {"groups": [["vctk/p1", "vctk/p2"]]}):
            self.assertIsNone(why("x.json", o), o)
        self.assertIsNone(why("x.tsv", f"{a}\tF\n{b}\tM\n"))
        one = b'{"speaker": "commonvoice/%016x"}' % 0xABCDEF0123456789
        self.assertTrue(foreign("x.json", one))
        self.assertTrue(foreign("bench/test_m3b_report.py", one + one.replace(b"abc", b"abd")))
        self.assertTrue(foreign("x.jsonl", b"cv_" + b"0a" * 8))
        self.assertFalse(foreign("x.json", b'{"x": 1.234567890123456e-05, "sha256": "' + b"0a" * 32 + b'"}'))


if __name__ == "__main__":
    unittest.main()
