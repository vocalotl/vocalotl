"""The confirm run's shell steps, taken from the workflow as they stand and run on made-up speakers (needs the release build):
python3 -I bench/livebreath5/test_confirm5.py"""

import contextlib, io, json, os, re, shutil, stat, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import schema5  # noqa: E402
import synth5  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
BIN = os.path.join(HERE, "target/release/vocalotl-breath5")
JUDGE = "Breathiness, the registered criteria"
RESONANCE, FALLBACK = "Resonance, by itself", "Resonance not judged"
NOT_JUDGED = "VERDICT resonance: NOT JUDGED\n"


def block(name):
    """The `run: |` text of the one step whose name starts so."""
    steps = re.findall(rf"^( +)- name: {re.escape(name)}[^\n]*\n(.*?)(?=^\1- |\Z)", WORKFLOW, re.M | re.S)  # fmt: skip
    assert len(steps) == 1, name
    body = steps[0][1].split("run: |\n", 1)[1].splitlines()
    pad = len(body[0]) - len(body[0].lstrip())
    return "\n".join(l[pad:] for l in body) + "\n"


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


WORKFLOW = read(os.path.join(ROOT, ".github/workflows/live-breath5.yml"))


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def speakers(path):
    return [json.loads(l) for l in read(path).splitlines()]


def lines(us):
    return "".join(json.dumps(u) + "\n" for u in us)


# a vocalotl-breath5 that works (and does a trace it has done before from memory), then leaves one field out of one speaker's figures
LOSSY = """#!/usr/bin/env python3
import json, os, shutil, subprocess, sys
out = sys.argv[sys.argv.index("--out") + 1]
kept = os.path.join(os.environ["KEPT"], os.path.basename(out) + ("d" if "--dots" in sys.argv else ""))
r = 0
if not os.path.exists(kept):
    r = subprocess.run([os.environ["REAL"], *sys.argv[1:]]).returncode
    if r == 0:
        shutil.copy(out, kept)
if r == 0:
    shutil.copy(kept, out)
if r == 0 and os.environ.get("LOSE") and out.endswith("sim_3"):
    us = [json.loads(l) for l in open(out)]
    c = us[0]["conds"]["room 20"]
    for k in [c, *c["rules"].values()]:
        k.pop(os.environ["LOSE"], None)
    open(out, "w").write("".join(json.dumps(u) + "\\n" for u in us))
sys.exit(r)
"""


class Confirm(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        cls.kept = os.path.join(cls.tmp, "kept")
        os.makedirs(cls.kept)
        cls.made = os.path.join(cls.tmp, "made")
        synth5.main(cls.made, 16)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def confirm(self, change=None, lose=None, crash=None):
        """The judging steps as Actions runs them, one after the other: ({file: text} as it would be uploaded, exit codes, what was printed)."""
        with tempfile.TemporaryDirectory(dir=self.tmp) as t:
            os.makedirs(f"{t}/temp")
            shutil.copytree(self.made, f"{t}/temp/w")
            os.symlink(os.path.join(ROOT, "bench"), f"{t}/bench")
            if change:
                p = f"{t}/temp/w/trace_0.jsonl"  # the first one read
                us = speakers(p)
                change(us[0])
                write(p, lines(us))
            env = {**os.environ, "RUNNER_TEMP": f"{t}/temp"}
            if not change:
                w = f"{t}/lossy"
                write(w, LOSSY)
                os.chmod(w, stat.S_IRWXU)
                env |= {"BREATH5": w, "REAL": BIN, "LOSE": lose or "", "KEPT": self.kept}  # fmt: skip
            if crash:  # a python3 that writes something and dies when asked for this
                os.makedirs(f"{t}/bin")
                write(
                    f"{t}/bin/python3",
                    f'#!/bin/bash\ncase "$*" in *"{crash}"*) echo partly; exit 1;; esac\nexec {sys.executable} "$@"\n',
                )
                os.chmod(f"{t}/bin/python3", stat.S_IRWXU)
                env["PATH"] = f"{t}/bin:{env['PATH']}"
            codes, said = [], ""
            for name in (JUDGE, RESONANCE, FALLBACK):
                write(f"{t}/step.sh", block(name))
                r = subprocess.run(["bash", "-e", f"{t}/step.sh"], cwd=t, env=env, capture_output=True, text=True)  # fmt: skip
                codes.append(r.returncode)
                said += r.stdout + r.stderr
                if r.returncode and name != RESONANCE:  # the one step with continue-on-error
                    break
            files = {f: read(f"{t}/{f}") for f in os.listdir(t) if f.endswith("5.txt")}
            return files, codes, said

    def whole(self, text, name):
        self.assertRegex(text, rf"(?m)^VERDICT {name}: (NOT )?ALL PASS$")
        self.assertEqual(text.count("VERDICT"), 1)
        self.assertTrue(text.endswith("END OF FIGURES\n"))

    def test_good_input(self):
        files, codes, _ = self.confirm()
        self.assertEqual(codes, [0, 0, 0])
        self.assertEqual(set(files), {"breathiness5.txt", "resonance5.txt"})
        self.whole(files["breathiness5.txt"], "breathiness")
        self.whole(files["resonance5.txt"], "resonance")
        self.assertNotIn("dots", files["breathiness5.txt"])

    def test_breathiness_breaks(self):
        """Nothing at all is left to upload, and the later steps do not run."""

        def no(k):
            return lambda u: next(c for c in u["conds"] if c["name"] == "room 20").pop(k)  # fmt: skip

        # read by the binary; by the criteria; and by the last table, after the verdict is written
        cases = [dict(change=no("lv")), dict(lose="flips"), dict(lose="off")]
        cases += [dict(crash=x) for x in ("criteria5.py rules breathiness", "criteria5.py judge breathiness", "score5.py rules", "score5.py places", "score5.py off")]  # fmt: skip
        for how in cases:
            files, codes, said = self.confirm(**how)
            self.assertEqual((files, len(codes)), ({}, 1), how)
            self.assertNotEqual(codes[0], 0, how)
            self.assertIn("judging breathiness broke", said)
            self.assertNotIn("made-up", said)  # no speaker named

    def test_resonance_breaks(self):
        """Breathiness is published whole; resonance says so and nothing else."""

        def no(u):
            next(c for c in u["conds"] if c["name"] == "room 20").pop("dots")

        cases = [dict(change=no), dict(lose="dots"), dict(lose="dot_off")]
        cases += [dict(crash=x) for x in ("criteria5.py rules resonance", "criteria5.py judge resonance", "dots5.py")]  # fmt: skip
        for how in cases:
            files, codes, said = self.confirm(**how)
            self.assertNotEqual(codes[1], 0, how)
            self.assertEqual((codes[0], codes[2]), (0, 0), how)
            self.whole(files["breathiness5.txt"], "breathiness")
            self.assertEqual(files["resonance5.txt"], NOT_JUDGED, how)
            self.assertIn("judging resonance broke", said)
            self.assertNotIn("made-up", said)

    def test_the_form_is_checked_first(self):
        paths = [os.path.join(self.made, f) for f in sorted(os.listdir(self.made))]
        self.assertEqual(schema5.read(paths, True), (None, True))
        self.assertIn("not 240", schema5.read(paths)[0])
        good = speakers(paths[5])
        at = next(i for i, c in enumerate(good[0]["conds"]) if c["name"] == "room 20")

        def bad(put):
            u = json.loads(json.dumps(good[0]))
            put(u, u["conds"][at])
            p = os.path.join(self.tmp, "bad.jsonl")
            write(p, lines([u]))
            return schema5.read([*paths[:5], p, *paths[6:]], True)

        faults = [lambda u, c, k=k: c.pop(k) for k in sorted(schema5.FIELDS | {"dots"})]
        faults += [
            lambda u, c: u["conds"].pop(),
            lambda u, c: u.pop("sex"),
            lambda u, c: u.update(id="made-up 0"),
            lambda u, c: c["value"].pop(),
            lambda u, c: c["local"].append(1),
            lambda u, c: c["lv"].pop(),
            lambda u, c: c["lv"].extend([0] * 11),
            lambda u, c: c["lv"].__setitem__(9, None),
            lambda u, c: c["lv"].__setitem__(9, float("nan")),
            lambda u, c: c["value"].__setitem__(40, "3"),
            lambda u, c: c["dots"].__setitem__(0, [1, 2, 3]),
            lambda u, c: c.update(more=1),
        ]
        for i, put in enumerate(faults):
            self.assertTrue(bad(put)[0], i)

        # a three minute stream one update short, whole in itself
        def short(u, c):
            x = next(x for x in u["conds"] if x["name"] == "spells babble")
            for k in ("value", "local", "speech"):
                x[k] = x[k][:-1]
            x["lv"] = x["lv"][:-10]

        self.assertEqual(bad(short)[0], "spells babble: not three minutes long")

    def test_the_program_is_checked_before_the_marker(self):
        """One update whose figure is not the app's: refused, and nothing said but pass or fail."""
        paths = [os.path.join(self.made, f) for f in sorted(os.listdir(self.made))]
        us = speakers(paths[0])
        us[0]["conds"][7]["mismatch"] = 1
        p = os.path.join(self.tmp, "off.jsonl")
        write(p, lines(us))
        self.assertEqual(schema5.read([p, *paths[1:]], True), (None, False))
        cmd = [sys.executable, "-I", os.path.join(HERE, "schema5.py"), "--any"]
        r = subprocess.run([*cmd, p, *paths[1:]], capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stderr), (1, ""))
        self.assertEqual(r.stdout, "form: pass\nthe app's own figures: fail\n")
        r = subprocess.run([*cmd, *paths], capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout), (0, "form: pass\nthe app's own figures: pass\n"))  # fmt: skip

    def test_the_order_of_the_steps(self):
        job = WORKFLOW[WORKFLOW.index("\n  judge:\n") : WORKFLOW.index("\n  sim:\n")]
        at = [job.index(x) for x in ("their form only", "made-up speakers", "Scoring starts", JUDGE, "name: live-breath5-confirm\n", "cat breathiness5.txt", RESONANCE, FALLBACK, "name: live-breath5-confirm-resonance\n", "cat resonance5.txt")]  # fmt: skip
        self.assertEqual(at, sorted(at))
        before = job[: at[2]].split("made-up speakers")[0]
        self.assertNotRegex(before, r"judge5|criteria5|score5|breath5 sim")
        self.assertEqual(job.count("always()"), 1)  # only the clean-up
        self.assertEqual(job.count("continue-on-error"), 1)
        self.assertIn("continue-on-error", job[at[6] : at[7]])

    def test_no_group_before_or(self):
        """bash ignores set -e in a group, loop or function that stands before ||, && or in a condition."""
        for text in (
            WORKFLOW,
            read(os.path.join(HERE, "judge5.sh")),
        ):  # fmt: skip
            code = "\n".join(l.split(" #")[0] for l in text.splitlines())
            self.assertNotRegex(code, r"(?m)^\s*(\}|\)|done|fi|esac)[^\n]*(\|\||&&)")


if __name__ == "__main__":
    unittest.main()
