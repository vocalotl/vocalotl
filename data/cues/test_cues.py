#!/usr/bin/env python3
"""Offline tests of collect.py (selection), merge.py and public_ids.py (public Common Voice table), on made-up rows. Run: python3 -I data/cues/test_cues.py"""

import hashlib, json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import collect, merge, public_ids


class Collect(unittest.TestCase):
    def test_artifacts_skip_commonvoice_and_pick_newest(self):
        A = lambda n, t, **k: {"name": n, "created_at": t, "expired": False, "id": 1, **k}
        got = collect.pick_artifacts(
            [
                A("cues-vctk-all-0of8", "2026-12-13T00:00:00Z"),
                A("cues-vctk-all-0of8", "2026-12-14T00:00:00Z"),
                A("cues-commonvoice-cv26-0of8", "2026-12-14T00:00:00Z"),
                A("cues-vctk-all-1of8-tar", "2026-12-14T00:00:00Z"),
                A("cues-vctk-smoke", "2026-12-14T00:00:00Z"),
                A("cues-vctk-all-2of8", "2026-12-01T00:00:00Z"),
                A("cues-vctk-all-3of8", "2026-12-15T00:00:00Z"),
                A("other", "2026-12-14T00:00:00Z"),
            ],
            "2026-12-12T05:00:00Z",
            "2026-12-15T00:00:00Z",
        )
        self.assertEqual(sorted(got), ["cues-vctk-all-0of8"])
        self.assertEqual(got["cues-vctk-all-0of8"]["created_at"], "2026-12-14T00:00:00Z")

    def test_cv_assets_same_semantics(self):
        A = lambda n, t, **k: {"name": n, "created_at": t, "id": 1, "state": "uploaded", **k}
        got = collect.pick_cv_assets(
            [
                A("cues-commonvoice-cv26-0of8-m2.r11.jsonl", "2026-12-14T00:00:00Z"),
                A("cues-commonvoice-cv26-0of8-m2.r12.jsonl", "2026-12-14T06:00:00Z"),
                A("cues-commonvoice-cv26-0of8-m2.r13.jsonl", "2026-12-16T00:00:00Z"),  # after until
                A("cues-commonvoice-cv26-0of8-m2.r11.summary.txt", "2026-12-14T00:00:00Z"),
                A("cues-commonvoice-cv26-1of8.r5.jsonl", "2026-12-01T00:00:00Z"),  # before since
                A("cues-commonvoice-smoke-0of1.r6.jsonl", "2026-12-14T00:00:00Z"),
                A("cues-commonvoice-cv26-2of8.r7.jsonl", "2026-12-14T00:00:00Z", state="starter"),
            ],
            "2026-12-12T05:00:00Z",
            "2026-12-15T00:00:00Z",
        )
        self.assertEqual(sorted(got), ["cues-commonvoice-cv26-0of8-m2"])
        self.assertEqual(got["cues-commonvoice-cv26-0of8-m2"]["name"], "cues-commonvoice-cv26-0of8-m2.r12.jsonl")


class Hum(unittest.TestCase):
    ROW = {
        "kind": "speaker",
        "speaker": "abc",
        "status": "ok",
        "cues": {"f0g_hum_frac": 0.1, "hum_found_frac": 0, "hum_level_db": None, "hum_mains_hz": 50, "scale": 1.0, "f0_median_hz": 110},
        "dsp": {"hum": {"x": 1}, "f0": {"hum_frac": 0.2, "median_hz": 1}, "f0_variants": {"all_raw": {"hum_frac": 0, "n": 3}, "gated_clean": {"hum_frac": 0}}},
        "list": [{"hum_frac": 1, "keep": 2}],
        "human": 1,
    }

    def test_strip(self):
        s = merge.strip_hum(self.ROW)
        self.assertEqual(s["cues"], {"scale": 1.0, "f0_median_hz": 110})
        self.assertEqual(s["dsp"], {"f0": {"median_hz": 1}, "f0_variants": {"all_raw": {"n": 3}, "gated_clean": {}}})
        self.assertEqual(s["list"], [{"keep": 2}])
        self.assertEqual(s["human"], 1)  # `human` is not a hum key
        self.assertIn("hum_frac", self.ROW["dsp"]["f0"])  # input untouched

    def test_merge_other_corpus_unchanged(self):
        with tempfile.TemporaryDirectory() as d:
            write_shard(d, [dict(self.ROW, version={"v": 1}, n_utterances_ok=1, quality={"duration_s": 3.6})])
            subprocess.run([sys.executable, "-I", f"{HERE}/merge.py", "vctk", f"{d}/in", f"{d}/out", "v9"], check=True, capture_output=True)
            self.assertEqual(sorted(os.listdir(f"{d}/out")), ["vctk.speakers.v9.jsonl", "vctk.stats.v9.json", "vctk.utterances.v9.jsonl.gz"])


def write_shard(d, rows):
    os.makedirs(f"{d}/in", exist_ok=True)
    with open(f"{d}/in/s.jsonl", "w") as f:
        for r in rows:
            utt = {"kind": "utterance", "speaker": r["speaker"], "status": "ok", "version": r["version"], "quality": {"duration_s": 3.6}, "utt": "u1"}
            f.write(json.dumps(utt) + "\n" + json.dumps(r) + "\n")


def made_up_id(i):
    return hashlib.sha256(f"made-up client {i}".encode()).hexdigest()[:16]


def made_up_row(i, extra=0.0):
    return {
        "kind": "speaker", "speaker": made_up_id(i), "status": "ok", "corpus": "commonvoice", "n_utterances_ok": 1,
        "version": {"git": "0123456789abcdef0123"}, "quality": {"duration_s": 3.6},
        "meta": {"sex": "F", "age": "twenties", "accents": f"made-up accent {i}"},
        "cues": {"scale": i + extra, "hum_mains_hz": 50}, "dsp": {"f0": {"hum_frac": 0.2, "median_hz": 100.5 + i}},
    }  # fmt: skip


class PublicTable(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.d = t.name
        self.ids = f"{self.d}/ids.json"
        public_ids.save_map(self.ids, {})

    def merge(self, rows, ver="v9", args=None):
        write_shard(self.d, rows)
        args = ["--ids", self.ids] if args is None else args
        return subprocess.run([sys.executable, "-I", f"{HERE}/merge.py", "commonvoice", f"{self.d}/in", f"{self.d}/out", ver, *args], capture_output=True, text=True)

    def table(self, name):
        with open(f"{self.d}/out/commonvoice.speakers.{name}.jsonl") as f:
            return [json.loads(x) for x in f]

    def test_public_rows(self):
        p = self.merge([made_up_row(i) for i in range(40)])
        self.assertEqual(p.returncode, 0, p.stderr)
        pub, full = self.table("v9.public"), self.table("v9")
        text = open(f"{self.d}/out/commonvoice.speakers.v9.public.jsonl").read()
        ids = public_ids.load_map(self.ids)
        self.assertEqual((len(pub), len(full), len(ids)), (40, 40, 40))
        self.assertNotIn("accent", text)
        self.assertNotIn("hum", text)
        for i in range(40):
            self.assertNotIn(made_up_id(i), text + p.stdout + p.stderr)
        for q in ids.values():
            self.assertNotIn(q, p.stdout + p.stderr)
        self.assertEqual([r["speaker"] for r in pub], sorted(ids.values()))
        self.assertNotEqual([r["cues"]["scale"] for r in pub], [r["cues"]["scale"] for r in full])  # another order
        by = {r["speaker"]: r for r in pub}
        for r in full:
            want = merge.strip_hum(r)
            del want["meta"]["accents"]
            self.assertEqual(by[ids[r["speaker"]]], dict(want, speaker=ids[r["speaker"]]))

    def test_same_id_in_every_version_and_new_ids_are_random(self):
        self.merge([made_up_row(i) for i in range(5)], "v8")
        first = public_ids.load_map(self.ids)
        self.merge([made_up_row(i, 0.5) for i in range(7)], "v9")
        both = public_ids.load_map(self.ids)
        self.assertEqual({k: both[k] for k in first}, first)
        self.assertEqual(len(both), 7)
        self.assertEqual({r["speaker"] for r in self.table("v8.public")}, set(first.values()))
        other = {}
        public_ids.add_missing(other, list(first))  # the same speakers drawn again
        self.assertTrue(set(other.values()).isdisjoint(first.values()))

    def test_map_is_needed_valid_and_private(self):
        self.assertNotEqual(self.merge([made_up_row(1)], args=[]).returncode, 0)
        self.assertNotEqual(self.merge([made_up_row(1)], args=["--ids", f"{self.d}/none.json"]).returncode, 0)
        self.assertFalse(os.path.exists(f"{self.d}/out/commonvoice.speakers.v9.public.jsonl"))
        for bad in ({made_up_id(1): "cv_" + made_up_id(1)}, {made_up_id(1): made_up_id(2)}, {"a": "cv_" + "0" * 16, "b": "cv_" + "0" * 16}):
            public_ids.save_map(self.ids, bad)
            with self.assertRaises(SystemExit) as e:
                public_ids.load_map(self.ids)
            self.assertNotIn(made_up_id(1), str(e.exception))
        self.assertEqual(os.stat(self.ids).st_mode & 0o777, 0o600)

    def test_check(self):
        ok = {"speaker": "cv_" + "0a" * 8, "version": {"git": "0" * 40}, "meta": {"age": "teens"}, "cues": {"x": 0.1234567890123456}}
        found = lambda *rows: public_ids.problems(json.dumps(r) for r in rows)
        self.assertEqual(found(ok), {})
        self.assertIn("accents key", found(dict(ok, meta={"accents": ""})))
        self.assertIn("accents key", found(dict(ok, dsp=[{"accent": 1}])))
        self.assertIn("hum key", found(dict(ok, cues={"hum_mains_hz": 50})))
        self.assertIn("speaker is not a random public id", found(dict(ok, speaker=made_up_id(1))))
        self.assertIn("hashed id", found(dict(ok, meta={"client": made_up_id(1)})))
        self.assertIn("hashed id", found(dict(ok, meta={"groups": ["commonvoice/" + made_up_id(1)]})))
        self.assertIn("repeated speaker", found(ok, ok))
        self.assertIn("not in the order of the public ids", found(dict(ok, speaker="cv_" + "0b" * 8), ok))
        self.assertIn("empty table", found())
        bad = f"{self.d}/bad.jsonl"
        with open(bad, "w") as f:
            f.write(json.dumps(dict(ok, speaker=made_up_id(1))) + "\n")
        p = subprocess.run([sys.executable, "-I", f"{HERE}/public_ids.py", "check", bad], capture_output=True, text=True)
        self.assertEqual(p.returncode, 1)
        self.assertNotIn(made_up_id(1), p.stdout + p.stderr)

    def test_restore(self):
        self.merge([made_up_row(i) for i in range(20)])
        out = f"{self.d}/private.jsonl"
        p = subprocess.run([sys.executable, "-I", f"{HERE}/public_ids.py", "restore", self.ids, f"{self.d}/out/commonvoice.speakers.v9.public.jsonl", out], capture_output=True, text=True)
        self.assertEqual(p.stdout, "20 lines\n")
        with open(out) as f:
            got = [json.loads(x) for x in f]
        want = [merge.strip_hum(r) for r in self.table("v9")]
        for r in want:
            del r["meta"]["accents"]
        self.assertEqual(got, want)  # same ids, same order


if __name__ == "__main__":
    unittest.main()
