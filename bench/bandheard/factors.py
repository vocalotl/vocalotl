"""How much wider the shown range has to be, per case (docs/research/prereg-heard-factors.md).

    python3 -I factors.py OUT.md OUT.json --sessions sessions_dev_*.jsonl --rows ROWS.jsonl ...

ROWS: rows of measure.mjs of both parts of the narrow-band study. Only pooled figures leave this script (bench/private_out.py)."""

import argparse, json, math, sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
for p in ("bench/mapheard", "bench/bandheard", "bench"):
    sys.path.insert(0, str(REPO / p))
import map_dimensions as D  # noqa: E402
import map_heard as H  # noqa: E402
import private_out as P  # noqa: E402
import score as S  # noqa: E402

GRID = [round(1 + 0.05 * i, 2) for i in range(41)]
HOLD, NEAR = 0.90, 0.03
DRAWS, ERRORS, SEED = 400, 20, 20261224
SESSIONS = 3  # the most of one speaker
SNR, VOWELS = 20, 20
CASES = ("good", "5 to 7 kHz, without s", "15 to 20 dB", "10 to 19 vowels")
CUES = list(S.BANDS)


class Heard:
    """Heard as in the app, over many widenings at once: noise is added to the measurements, times the widening."""

    def __init__(self):
        self.fit, self.thr = H.shipped_model(REPO / "bench/m3/m3_model.json")
        frozen = json.loads((REPO / "bench/map_dimensions_frozen.json").read_text())
        self.sigma_e = np.array(frozen["sigma_e"])
        rng = np.random.default_rng(SEED)
        chol = np.linalg.cholesky(self.sigma_e)
        self.noise = rng.standard_normal((DRAWS, len(CUES))) @ chol.T

    def z(self, values):
        return (np.asarray(values, float) - self.fit.center) / self.fit.scale

    def place(self, z, v, widen=()):
        """(position, [(lo, hi) per widening]) of standardised measurements, or None when no estimate is given."""
        i = np.flatnonzero(np.isfinite(z))
        if len(i) < H.MIN_CORE_CUES:
            return None
        extra = self.fit.tau2 * self.fit.effect_mask
        k = CUES.index("ln_s")
        extra[k] += v / self.fit.scale[k] ** 2
        w = np.array([0.0, *widen])[:, None]
        n, maha, ll = self.noise[:, i], [], []
        for c in (H.F, H.M):
            cov = self.fit.sigma[c][np.ix_(i, i)] + np.diag(extra[i])
            r, inv = z[i] - self.fit.mu[c][i], np.linalg.inv(cov)
            ni = n @ inv
            m = r @ inv @ r + 2 * w * (ni @ r) + w**2 * (ni * n).sum(1)
            maha.append(m)
            ll.append(-0.5 * (m + np.linalg.slogdet(cov)[1]))
        cut = [H.chi2.isf(t, len(i)) for t in self.thr]
        less = (maha[H.F] > cut[H.F]) & (maha[H.M] > cut[H.M])
        if less[0, 0]:
            return None
        typical = H.typical_llr(self.fit, z * self.fit.scale + self.fit.center, v)
        at = H.position(ll[0] - ll[1], typical)
        ends = []
        for a, out in zip(at[1:], less[1:]):
            kept = a[~out]
            ends.append(tuple(np.percentile(kept, [5, 95])) if len(kept) else None)
        return float(at[0, 0]), ends


def holds(place, other):
    """Per widening: is the other position inside the range, both cut at the ends of the drawn scale?"""
    b = S.clamp(other)
    return [e is not None and S.clamp(e[0]) <= b <= S.clamp(e[1]) for e in place[1]]


def session_errors(paths, repo=str(REPO), speech=None):
    """{label: [errors of a speaker, sessions x 7, standardised]}: how far one good session lies from the speaker's usual value;
    speech: (least, most) seconds of speech in it."""
    D.check_inputs(paths, None)
    spk, _ = D.load_sessions(paths, repo)
    model = D.Model(
        REPO / "bench/m3/m3_model.json", REPO / "bench/m3/frozen_params.json"
    )
    limited, blanks = D.band_limited(repo)
    out = {"F": [], "M": []}
    for k in sorted(spk):
        zs = []
        for j in spk[k]["sessions"]:
            q = j.get("quality") or {}
            if j.get("status") != "ok" or not j.get("complete"):
                continue
            if not (
                D.num(q.get("snr_db")) >= SNR
                and D.num(q.get("n_vowel_tokens")) >= VOWELS
            ):
                continue
            if speech and not speech[0] <= D.num(q.get("speech_s")) <= speech[1]:
                continue
            z = model.z(
                D.raw_cues(j, blanks if k in limited else [], model.f0_min_frames)
            )
            if np.isfinite(z).all():
                zs.append((-(j.get("n_clips_table") or 0), len(zs), z))
        zs = np.array([z for _, _, z in sorted(zs, key=lambda t: t[:2])[:SESSIONS]])
        n = len(zs)
        if n > 1:
            out[spk[k]["sex"]].append((zs - zs.mean(0)) * math.sqrt(n / (n - 1)))
    return out


def clean(r):
    """A full-band take with an estimate and nothing against its resonance."""
    return (
        not r["fatal"]
        and "at" in r["arms"]["all"]
        and r["snr"] is not None
        and r["snr"] >= SNR
        and not r["excluded"].get("scale")
    )


def takes(rows):
    """{case: {(corpus, speaker): (label, [(usual row, row as recorded, left out)])}}"""
    by, label = {}, S.labels()
    for r in rows:
        key = (r["corpus"], str(r["speaker"]))
        by.setdefault(key, {}).setdefault(r["length"], {})[r["variant"]] = r
    out = {c: {} for c in CASES}

    def add(case, key, usual, now, drop=()):
        if now and not now["fatal"]:
            mine = out[case].setdefault(key, (label[(S.CORPUS[key[0]], key[1])], []))
            mine[1].append((usual, now, drop))

    for key, lengths in sorted(by.items()):
        for length in S.LENGTHS:
            v = lengths.get(length, {})
            full = v.get("full")
            if not full or not clean(full):
                continue
            if length == "long":
                add(CASES[0], key, full, full)
                for brief in ("short", "8s", "5s"):  # the longest in the range
                    r = lengths.get(brief, {}).get("full")
                    if not r or r["fatal"] or (r["snr"] or 0) < SNR:
                        continue
                    if 10 <= r.get("vowels", 0) < VOWELS:
                        add(CASES[3], key, full, r)
                        break
            for name in ("5.5 steep", "5.5 gentle"):
                add(CASES[1], key, full, v.get(name), ("ln_speak",))
            for name, r in v.items():
                if name.split()[0] in ("white", "pink", "talk") and not r["fatal"]:
                    if 15 <= (r["snr"] or 0) < SNR and r["vowels"] >= VOWELS:
                        add(CASES[2], key, full, r)
    return out


def values(r, drop=()):
    return [
        math.nan if c in drop or r["values"][c] is None else r["values"][c]
        for c in CUES
    ]


def case_holds(heard, people, errors, turned=False):
    """{label: [(private, share of this person's takes whose range holds the usual position, per widening)]}

    turned: the range is drawn around the usual position and has to hold the take, as for a map voice."""
    rng, out = np.random.default_rng(SEED), {"F": [], "M": []}
    for key, (label, items) in people.items():
        seen = []
        for usual, now, drop in items:
            for _ in range(max(1, ERRORS // len(items))):
                mine = errors[label][rng.integers(len(errors[label]))]
                e = mine[rng.integers(len(mine))]
                other = heard.z(values(usual)), usual["vLnS"]
                drawn = heard.z(values(now, drop)) + e, now["vLnS"]
                if turned:
                    other, drawn = drawn, other
                there, here = heard.place(*other), heard.place(*drawn, GRID)
                if there and here:
                    seen.append(holds(here, there[0]))
        if seen:
            out[label].append((key[0] == "cv", np.mean(seen, axis=0)))
    return out


def factor(shares):
    """The smallest widening whose mean of the women's and the men's share is 90 %, or None."""
    both = np.mean(
        [np.mean([s for _, s in g], axis=0) for g in shares.values()], axis=0
    )
    ok = np.flatnonzero(both >= HOLD - 1e-9)
    return GRID[ok[0]] if len(ok) else None


def cue_holds(errors, sigma_e):
    """{measurement: {label: [(True, share of the person's sessions inside the shown one-take error, per widening)]}}"""
    half = 1.645 * np.sqrt(np.diag(sigma_e))
    return {
        c: {
            g: [
                (True, np.mean([np.abs(e[:, i]) <= half[i] * w for w in GRID], axis=1))
                for e in people
            ]
            for g, people in errors.items()
        }
        for i, c in enumerate(CUES)
    }


def line(name, shares, w):
    """(a table row: what each group holds at widening 1 and at w; whether both are near 90 % at w)"""
    cells, near = [], w is not None
    for i in (0, GRID.index(w) if w else len(GRID) - 1):
        for g in "FM":
            parts = []
            for private in (False, True):
                s = [x[i] for p, x in shares[g] if p == private]
                parts.append((round(sum(s)), len(s)))  # a person's takes count as one
            cells.append(P.share(*parts))
            if i or w == 1:
                near &= abs(np.mean([x[i] for _, x in shares[g]]) - HOLD) <= NEAR
    n = [
        P.tens(sum(not p for p, _ in shares[g]), sum(p for p, _ in shares[g]))
        for g in "FM"
    ]
    row = " | ".join([name, *n, "none" if w is None else f"{w:.2f}", *cells])
    return f"| {row} |", bool(near)


HEAD = [
    "| | Women | Men | Factor | Women, factor 1 | Men, factor 1 | Women, with it | Men, with it |",
    "|" + "---|" * 8,
]


def arguments():
    ap = argparse.ArgumentParser()
    ap.add_argument("md")
    ap.add_argument("json")
    ap.add_argument("--sessions", nargs="+", required=True)
    ap.add_argument("--rows", nargs="+", required=True)
    return ap.parse_args()


def read(paths):
    """The rows, each take once."""
    rows = {}
    for f in paths:
        for l in open(f):
            r = json.loads(l)
            key = tuple(str(r[k]) for k in ("corpus", "speaker", "length", "variant"))
            # the full-band take is in both parts; the one of part 2 has the number of vowels
            if key not in rows or "vowels" in r:
                rows[key] = r
    return rows.values()


def main():
    a = arguments()
    heard = Heard()
    errors = session_errors(a.sessions)
    people = takes(read(a.rows))
    md = ["## The range of Heard as", "", *HEAD]
    js = {"cases": {}, "measurements": {}}

    def both(name, shares, good):
        """A row with its own factor and one with the factor of a good take."""
        own = factor(shares)
        first, _ = line(f"{name}, own factor", shares, own)
        second, near = line(f"{name}, factor of a good take", shares, good)
        md.extend([first, second])
        return {"own": own, "good_is_near_90": near}

    for case in CASES:
        shares = case_holds(heard, people[case], errors)
        w = factor(shares)
        text, near = line(case, shares, w)
        md.append(text)
        js["cases"][case] = {"factor": w, "groups_near_90": near}
    good = js["cases"][CASES[0]]["factor"]
    turned = case_holds(heard, people[CASES[0]], errors, turned=True)
    js["map_voice"] = both("map voice", turned, good)
    md += ["", "## One-take error of each measurement", "", *HEAD]
    for c, shares in cue_holds(errors, heard.sigma_e).items():
        js["measurements"][c] = both(c, shares, good)
    Path(a.md).write_text("\n".join(md) + "\n")
    Path(a.json).write_text(json.dumps(js, indent=1) + "\n")


if __name__ == "__main__":
    main()
