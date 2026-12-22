"""Speakers of the held-/IY/ research (docs/research/prereg-held-iy.md). Standard library only; reads the database in place (svd.py).
   python3 -I bench/held/pick_speakers.py > bench/held/speakers.json   (run from the repo root)
Saarbruecken Voice Database, healthy subset (healthy.zip): recording type "n" with no pathology, speaker never recorded as pathological,
age 18-65 at the recording, the speaker's earliest such session in healthy.zip. The session must hold i_n, i_l, i_h, a_n and u_n, and
i_n (sustained /i/ at normal pitch) must last at least 1.0 s. Per sex, speakers ordered by sha256("20261221:held:<speaker>"): the first
20 eligible explore (calibration), the next 80 confirm (scored once)."""

import collections, datetime, hashlib, json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import svd  # noqa: E402

N_EXPLORE, N_CONFIRM = 20, 80
NEED = ("i_n", "i_l", "i_h", "a_n", "u_n")


def age(r):
    a, b = datetime.date.fromisoformat(r["AufnahmeDatum"]), datetime.date.fromisoformat(
        r["Geburtsdatum"]
    )
    return (a - b).days / 365.25


def main():
    rows = svd.metadata()
    z = svd.open_zip()
    names = set(z.namelist())
    sessions = {n.split("/")[0] for n in names}
    pathological = {
        r["SprecherID"] for r in rows if r["AufnahmeTyp"] == "p" or r["Pathologien"]
    }
    by = collections.defaultdict(list)
    for r in rows:
        if (
            r["AufnahmeTyp"] == "n"
            and not r["Pathologien"]
            and r["AufnahmeID"] in sessions
        ):
            by[r["SprecherID"]].append(r)
    cand = {"F": [], "M": []}
    for s, rs in by.items():
        if s in pathological:
            continue
        r = min(rs, key=lambda r: (r["AufnahmeDatum"], int(r["AufnahmeID"])))
        if not 18 <= age(r) <= 65:
            continue
        cand["F" if r["Geschlecht"] == "w" else "M"].append((s, r["AufnahmeID"]))
    out = {
        "rule": __doc__.split("\n", 2)[2].strip(),
        "source": {
            "zip": svd.ZIP_URL,
            "zip_size": svd.ZIP_SIZE,
            "metadata_sha256": svd.META_SHA256,
        },
        "explore": {},
        "confirm": {},
        "sex": {},
        "session": {},
        "excluded": {},
    }
    for sex in ("F", "M"):
        cand[sex].sort(
            key=lambda x: hashlib.sha256(f"20261221:held:{x[0]}".encode()).hexdigest()
        )
        ok, exc = [], collections.Counter()
        for s, sess in cand[sex]:
            if len(ok) >= N_EXPLORE + N_CONFIRM:
                break
            miss = [v for v in NEED if f"{sess}/vowels/{sess}-{v}.nsp" not in names]
            if miss:
                exc["missing file"] += 1
                continue
            with z.open(f"{sess}/vowels/{sess}-i_n.nsp") as f:
                d = svd.nsp_header_dur(f.read(256))
            if d is None or d < 1.0:
                exc["i_n under 1.0 s"] += 1
                continue
            ok.append((s, sess))
        out["explore"][sex] = [s for s, _ in ok[:N_EXPLORE]]
        out["confirm"][sex] = [s for s, _ in ok[N_EXPLORE:]]
        out["excluded"][sex] = dict(exc, eligible_by_metadata=len(cand[sex]))
        for s, sess in ok:
            out["sex"][s] = sex
            out["session"][s] = sess
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
