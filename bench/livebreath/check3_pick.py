"""Speakers of docs/research/prereg-live-breath-noise-real.md (faster "Too noisy"; the app's path on real voices). Standard library only.
   python3 -I bench/livebreath/check3_pick.py --table sessions_table.tsv --dev-list sessions_speakers_dev.txt
       --locked-list sessions_speakers_locked.locked.txt --drop-clients drop_clients.json
       --earlier livevq_phone_speakers.txt --earlier livevq_gate_speakers.txt --earlier livebreath_floor_speakers.txt [--earlier ...]
       --out LIST.txt --counts counts.json
Eligibility as bench/livebreath/floor_pick.py (Common Voice dev folds 0-3, F or M, not touched, disputed, excluded or dropped, in no
bench/ list, not locked, not in the dev session list, a session of at least 20 clips in the own subset), and further in none of the
`--earlier` lists: the phone check, the gate study (its explore speakers are the equivalence check's), the floor study, and any other
live study's list given. Per sex, ordered by sha256("20261222:livebreath-check3:<speaker>"): the first 12 explore, the next 40
confirm. LIST.txt (private), as floor_pick.py."""

import argparse, glob, hashlib, json, os, re, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../livevq"))
import phone_pick as P  # noqa: E402

N_EXPLORE, N_CONFIRM = 12, 40


def order(s):
    return hashlib.sha256(f"20261222:livebreath-check3:{s}".encode()).hexdigest()


def pick(splits, table, dev, locked, excluded, n_explore=N_EXPLORE, n_confirm=N_CONFIRM):
    """-> ([(speaker, subset, session, sex, 1, split)], counts). `excluded` holds the earlier live studies' speakers."""
    rows, counts = P.pick(splits, table, dev, locked, excluded, per_sex=10**9)
    out = []
    for sx in ("F", "M"):
        pool = sorted((r for r in rows if r[3] == sx and r[4] == 1), key=lambda r: order(r[0]))
        for i, r in enumerate(pool[: n_explore + n_confirm]):
            out.append(r + ("explore" if i < n_explore else "confirm",))
        for sp in ("explore", "confirm"):
            counts[f"{sx}/picked_{sp}"] = sum(1 for r in out if r[3] == sx and r[5] == sp)
    counts = {k: v for k, v in counts.items() if "picked_pool" not in k}
    return sorted(out), dict(sorted(counts.items()))


def main(argv=None):
    ap = argparse.ArgumentParser()
    for k in ("--table", "--dev-list", "--locked-list", "--drop-clients", "--out", "--counts"):
        ap.add_argument(k, required=True)
    ap.add_argument("--earlier", action="append", required=True)
    ap.add_argument("--splits", default=os.path.join(P.REPO, "data/splits/m3_speakers_commonvoice.json"))
    ap.add_argument("--exclusions", default=os.path.join(P.REPO, "data/validation/exclusions_commonvoice.json"))
    a = ap.parse_args(argv)
    excluded = {k.split("/", 1)[-1] for k in json.load(open(a.exclusions))["speakers"]}
    excluded |= set(json.load(open(a.drop_clients))["sids"])
    for f in sorted(glob.glob(os.path.join(P.REPO, "bench/**/*.json"), recursive=True)):
        excluded |= set(re.findall(r"\b[0-9a-f]{16}\b", open(f, encoding="utf-8").read()))
    earlier = set()
    for p in a.earlier:
        earlier |= P.read_ids(p)
    dev = P.read_ids(a.dev_list)
    rows, counts = pick(json.load(open(a.splits)), P.read_table(a.table), dev, P.read_ids(a.locked_list), excluded | earlier)
    got = {r[0] for r in rows}
    # fresh: none in an earlier live study, the dev session list or any list under bench/
    assert not got & earlier and not got & dev and not got & excluded
    counts["earlier_live_lists"] = len(a.earlier)
    counts["earlier_live_lists_size"] = len(earlier)
    with open(a.out, "w", encoding="utf-8") as f:
        f.write("".join("\t".join(str(x) for x in r) + "\n" for r in rows))
    json.dump({"picked": len(rows), "by_rule": counts}, open(a.counts, "w"), indent=1, sort_keys=True)
    print("picked", len(rows))


if __name__ == "__main__":
    main()
