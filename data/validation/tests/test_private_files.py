#!/usr/bin/env python3
"""The Common Voice pair and group files are private (vocalotl/vocalotl-data): fails when one is in the public tree again, by name or by content.
Prints file names only. Run in a git checkout: python3 -I data/validation/tests/test_private_files.py"""

import hashlib, json, os, re, subprocess, unittest

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../..")
NAME = re.compile(r"(groups_commonvoice|cv_validation)[^/]*\.(json|jsonl|tsv|csv|txt|log|gz)$")
ROSTER = "data/splits/rosters_commonvoice.tsv"
FROZEN = {  # pinned by bench/m3/FROZEN.json, so it cannot be changed; no other file, and no other version of it
    "data/splits/m3_speakers_commonvoice.json": "dfc0c3bf7400ea38dd5f5c5171e1ec5e8f50a829ecbf0b8714436e2f723b35b9"
}
HEX = re.compile(rb"(?<![0-9a-f])[0-9a-f]{16}(?![0-9a-f])")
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
    if len(ids(data)) < 1 or FROZEN.get(path) == hashlib.sha256(data).hexdigest():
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
        return f.read()


class PrivateFiles(unittest.TestCase):
    def test_public_tree(self):
        known = set(HEX.findall(read(ROSTER)))
        self.assertGreater(len(known), 6000)
        ids = finder(known)
        here = os.path.relpath(os.path.abspath(__file__), os.path.abspath(ROOT))
        found = [f"{p}: {why}" for p in tracked() if p != here for why in [bad(p, read(p), ids)] if why]
        self.assertEqual(found, [])

    def test_workflow_uploads_nothing_public(self):
        self.assertNotIn(b"upload-artifact", read(".github/workflows/cv-validate.yml"))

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
        split = next(iter(FROZEN))
        self.assertTrue(why(split, {"speakers": [{"speaker": a, "group": 3}]}))  # another version of the frozen file


if __name__ == "__main__":
    unittest.main()
