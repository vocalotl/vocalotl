"""Synthetic tests of score5.py, criteria5.py, guard5.py and arte.py: python3 -I bench/livebreath5/test_score5.py"""

import contextlib, hashlib, io, os, sys, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arte as A  # noqa: E402
import criteria5 as C  # noqa: E402
import dots5 as D  # noqa: E402
import guard5 as G  # noqa: E402
import score5 as S  # noqa: E402


def hist(**at):
    h = [0] * 36
    for k, n in at.items():
        h[int(k[1:]) - S.BIN0] = n
    return h


def cond(reading, noisy=None, flips=0, truth=35.0, rec="X", **more):
    noisy = noisy or hist()
    r = {"n": 300, "shown": sum(reading) + sum(noisy), "flips": flips, "noisy": noisy, "reading": reading}  # fmt: skip
    r |= {"cmp": sum(reading), "bad": sum(reading) // 10, **more}
    off = [[0.0, 0.0, 0.0] for _ in range(36)]
    off[12] = [100.0, 50.0, 20.0]
    return {"rec": rec, "truth": truth, "local": truth, "mismatch": 0, "off": off, "rules": {"R": r}}  # fmt: skip


def unit(loud_db=18.0, set_s=None):
    quiet = lambda: cond(hist(d36=280), hist(d36=20))
    c = {x: quiet() for x in ("clean", "long", *S.QUIET_STREAMS, "talker spells", "talker steady", "spells room", "spells babble")}  # fmt: skip
    for k in S.KINDS:
        c |= {f"{k} 30": quiet(), f"{k} 25": quiet(), f"{k} 20": cond(hist(d28=300))}
        c[f"{k} 15"] = cond(hist(d20=60), hist(d20=180, d25=60), 3, 20.0)
    ch = dict(set_s=set_s, clear_s=4.0, miss=[25, 100], loud_db=loud_db, quiet_db=36.0)
    for x in [*S.KINDS, "rarely", "breaths"]:
        c[f"change {x}"] = cond(hist(d36=200), hist(d18=100), 2, **ch)
    return {"sex": "F", "conds": c}


class Score(unittest.TestCase):
    def test_only_the_clear_cases_count(self):
        u = unit()
        self.assertAlmostEqual(S.loud(u, "R", S.steady()), 0.25)
        self.assertAlmostEqual(S.quiet(u, "R", S.steady()), 20 / 300)
        self.assertIsNone(S.loud(u, "R", ["room 20"]))  # 28 dB: neither
        self.assertAlmostEqual(S.flips(u, "R", ["room 15"]), 3)  # a minute of updates
        self.assertAlmostEqual(S.bad(u, "R", ["room 15"]), 0.1)

    def test_a_change_counts_where_it_is_one(self):
        got = S.change(unit(), "R", "change room")
        self.assertEqual(got, {"set": 60.0, "clear": 4.0, "miss": 0.25})
        got = S.change(unit(loud_db=25.0), "R", "change room")
        self.assertEqual(got, {"set": None, "clear": 4.0, "miss": None})

    def test_small_cells_are_not_printed(self):
        for show in (S.show_rules, S.show_places, S.show_off):
            for n in (9, 10):
                out = io.StringIO()
                with contextlib.redirect_stdout(out):
                    show([unit() for _ in range(n)])
                rows = [l for l in out.getvalue().splitlines() if l.startswith(("loud", "X", "room"))]  # fmt: skip
                self.assertEqual(any(c.isdigit() for l in rows for c in l.split("(")[-1].replace("under 10", "") if show != S.show_rules or "%" in l), n == 10, show)  # fmt: skip

    def test_counts_give_no_small_group_away(self):
        got = [S.people(n) for n in (9, 10, 19, 239, 240)]
        self.assertEqual(got, ["under 10", "10", "10", "230", "240"])


def run(f, *a):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        return f(*a), out.getvalue()


def judged(us):
    """({verdict: passed}, both texts), each verdict from lines with its own rules only."""
    ok, texts = {}, ""
    for name, rules in C.RULES_OF.items():
        mine = [u | {"conds": {k: c | {"rules": {r: c["rules"][r] for r in rules}} for k, c in u["conds"].items()}} for u in us]  # fmt: skip
        ok[name], text = run(C.judge, mine, name)
        texts += text
    return ok, texts


class Criteria(unittest.TestCase):
    def units(self, n=C.N_CONFIRM):
        """Speakers whose rules all do the same, but in a room change: the new one sets in time, today's hardly."""
        us = []
        for i in range(n):
            u = unit() | {"sex": "FM"[i % 2]}
            for c in u["conds"].values():
                r = c["rules"].pop("R")
                c["rules"] = {k: dict(r) for k in C.RULES}
                # 40 dots, 0.4 % brighter than those of the quiet voice; three in four have a like one
                d = [40, 40 * 0.004 + i % 2 * 0.04, 40, 0, 30, 0.12]
                for k in C.RULES:
                    c["rules"][k]["dots"] = {"in": list(d), "rest": list(d)}
                c["dot_off"] = [list(d) for _ in range(36)]
                if "set_s" in r:
                    c["rules"][C.OLD]["miss"] = [90, 100]
                    c["rules"][C.NEW] |= {"set_s": 12.0, "miss": [0, 100]}
            us.append(u)
        return us

    def test_pass_and_fail(self):
        us = self.units()
        self.assertEqual(C.ready(us), [])
        ok, text = judged(us)
        self.assertEqual(ok, {"breathiness": True, "resonance": True}, text)
        text = run(C.power, us, 20)[1]
        for name in C.VERDICTS:
            self.assertRegex(text, rf"every criterion, {name} +power 1\.000")
        for u in us:
            u["conds"]["change hum"]["rules"][C.NEW]["set_s"] = None
        ok, text = judged(us)
        self.assertEqual(ok, {"breathiness": False, "resonance": True})
        self.assertEqual(text.count(" FAIL"), 1)

    def test_resonance_is_a_verdict_of_its_own(self):
        for sign in (1, -1):  # darker is as wrong as brighter
            us = self.units()
            for u in us:
                for _, part in D.parts("hum"):
                    for c in ("hum 25", "hum 20", "hum 15", "change hum"):
                        if u["sex"] == "M":
                            u["conds"][c]["rules"][D.GATE]["dots"][part][1] = 40 * sign * 0.02  # fmt: skip
            ok, text = judged(us)
            self.assertEqual(ok, {"breathiness": True, "resonance": False})
            bad = [l for l in text.splitlines() if l.endswith("FAIL")]
            self.assertTrue(any("hum, men" in l for l in bad))
            self.assertFalse(any("women" in l or "hum" not in l for l in bad))
            self.assertIn("VERDICT breathiness: ALL PASS", text)
            self.assertIn("VERDICT resonance: NOT ALL PASS", text)

    def test_shift(self):
        t = [20, 0.4, 40, 0.4, 0, 0]
        self.assertAlmostEqual(D.of_sums(t), 0.01)
        self.assertIsNone(D.of_sums([19, 0.4, 40, 0.4, 0, 0]))
        self.assertAlmostEqual(C.value("size", [-1.0, -2.0, -3.0]), 2 + 1.96 / 3**0.5)

    def test_no_small_group_by_subtraction(self):
        us = [{"sex": "FM"[i < 11]} for i in range(20)]  # 9 women, 11 men
        self.assertEqual(D.by_sex(us, lambda u: 0.01).count("("), 1)
        self.assertEqual(D.by_sex([*us, {"sex": "F"}], lambda u: 0.01).count("("), 3)

    def test_a_faster_rule_must_also_be_low(self):
        us = self.units()
        for u in us:
            u["conds"]["change tone"]["rules"][C.NEW]["miss"] = [12, 100]
        ok, text = judged(us)
        self.assertFalse(ok["breathiness"])
        self.assertEqual(
            [l[:2] for l in text.splitlines() if l.endswith("FAIL")], ["A2"]
        )

    def test_what_cannot_be_judged(self):
        us = self.units(231)
        self.assertEqual(C.ready(us), [])
        self.assertIn("230 speakers", judged(us)[1])
        self.assertTrue(C.ready(us[:230]))
        self.assertTrue(
            C.ready(us, C.RULES_OF["resonance"])
        )  # five rules, not its three
        us[3]["conds"]["clean"]["mismatch"] = 1
        self.assertTrue(C.ready(us))
        self.assertFalse(any(judged(us)[0].values()))
        us[3]["conds"]["clean"]["mismatch"] = 0
        del us[3]["conds"]["long"]
        self.assertTrue(C.ready(us))

    def test_figures(self):
        # upper end of the one-sided 95 % Wilson interval: 8 of 124
        self.assertAlmostEqual(C.value("share", [1.0] * 8 + [0.0] * 116), 0.1109, 3)
        self.assertAlmostEqual(C.value("bound", [1.0, 2.0, 3.0, 2.0]), 2.6716, 3)


class Guard(unittest.TestCase):
    def state(self, **kw):
        frozen = b'{"trees": {"a": "x"}}'
        doc = f"`frozen5.json` sha256: `{hashlib.sha256(frozen).hexdigest()}`\n"
        s = dict(attempt=1, artifacts={G.BEGUN: [], G.FIGURES: []}, assets=["locked.tsv"], started_by=None, results="")  # fmt: skip
        return {**s, "prereg": doc, "frozen": frozen, "now": {"a": "x"}, **kw}

    def test_guard(self):
        ok = self.state()
        self.assertEqual(G.refusals(ok), [])
        for name, r in G.selftest(ok):
            self.assertTrue(r, name)
        for bad in (dict(prereg=""), dict(frozen=b""), dict(now={"a": None})):
            self.assertTrue(G.refusals(self.state(**bad)), bad)
        # the last named hash counts, so an amendment can freeze anew
        old = "`frozen5.json` sha256: `" + "0" * 64 + "`\n"
        self.assertEqual(G.refusals(self.state(prereg=old + ok["prereg"])), [])
        self.assertTrue(G.refusals(self.state(prereg=ok["prereg"] + old)))

    def test_recovery(self):
        broke = dict(assets=["locked.tsv", G.STARTED], started_by="7")
        begun = {G.BEGUN: [7], G.FIGURES: []}
        s = self.state(**broke, artifacts=begun)
        self.assertEqual(G.refusals(s, "7"), [])
        self.assertTrue(G.refusals(s))
        self.assertTrue(G.refusals(s, "8"))
        self.assertTrue(G.refusals(s | {"artifacts": begun | {G.FIGURES: [7]}}, "7"))
        self.assertTrue(G.refusals(s | {"assets": [G.STARTED, G.AGAIN]}, "7"))

    def test_guard_fails_closed(self):
        gone = G.subprocess.CompletedProcess([], 1, b"", b"gh: Not Found (HTTP 404)")
        with mock.patch.dict(os.environ, GITHUB_REPOSITORY="a/b"):
            with mock.patch.object(G, "gh", lambda *a, **k: gone):
                self.assertEqual(G.on_main("x", optional=True), b"")
                self.assertRaises(SystemExit, G.on_main, "x")
                self.assertRaises(SystemExit, G.state, "1")


class Arte(unittest.TestCase):
    def test_every_place_is_pinned(self):
        self.assertEqual({n + "_binaural.7z" for n in A.PLACES.values()}, set(A.pinned()))  # fmt: skip

    def test_the_recording_is_not_the_impulse_response(self):
        x = [f"1_{r}binaural_{e}.wav" for r in ("RIR_0deg_", "") for e in ("noEQ", "withEQ")]  # fmt: skip
        self.assertEqual(A.recording(x), "1_binaural_withEQ.wav")
        self.assertRaises(SystemExit, A.recording, x[:2])


if __name__ == "__main__":
    unittest.main()
