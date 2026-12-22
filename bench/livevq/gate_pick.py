"""Speakers of the live weight and breathiness speech-gate study (docs/research/prereg-live-vq-gate.md). Standard library only.
   python3 -I bench/livevq/gate_pick.py --table sessions_table.tsv --dev-list sessions_speakers_dev.txt
       --locked-list sessions_speakers_locked.locked.txt --drop-clients drop_clients.json
       --phone-list livevq_phone_speakers.txt --out LIST.txt --counts counts.json
Eligibility as bench/livevq/phone_pick.py (Common Voice dev folds 0-3, F or M, not touched, disputed, excluded or dropped, in no
bench/real list, not locked, a session of at least 20 clips in the own subset), and further: not in the dev session list (pool 1 only:
no earlier Common Voice session study read them) and not in the phone check's list (release cv-livevq-phone). Per sex, ordered by
sha256("20261222:livevq-gate:<speaker>"): the first N_EXPLORE explore, the next N_CONFIRM confirm. LIST.txt (private):
`<speaker>\\t<subset>\\t<session>\\t<sex>\\t1\\t<split>` per line. counts.json: aggregate counts only."""

import argparse, glob, hashlib, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone_pick as P  # noqa: E402

N_EXPLORE, N_CONFIRM = 12, 40


def order(s):
    return hashlib.sha256(f"20261222:livevq-gate:{s}".encode()).hexdigest()


def pick(
    splits, table, dev, locked, excluded, n_explore=N_EXPLORE, n_confirm=N_CONFIRM
):
    """-> ([(speaker, subset, session, sex, 1, split)], counts). `excluded` holds the phone check's speakers too."""
    rows, counts = P.pick(splits, table, dev, locked, excluded, per_sex=10**9)
    out = []
    for sx in ("F", "M"):
        pool = sorted(
            (r for r in rows if r[3] == sx and r[4] == 1), key=lambda r: order(r[0])
        )
        for i, r in enumerate(pool[: n_explore + n_confirm]):
            out.append(r + ("explore" if i < n_explore else "confirm",))
        for sp in ("explore", "confirm"):
            counts[f"{sx}/picked_{sp}"] = sum(
                1 for r in out if r[3] == sx and r[5] == sp
            )
    counts = {k: v for k, v in counts.items() if "picked_pool" not in k}
    return sorted(out), dict(sorted(counts.items()))


def main(argv=None):
    ap = argparse.ArgumentParser()
    for k in (
        "--table",
        "--dev-list",
        "--locked-list",
        "--drop-clients",
        "--phone-list",
        "--out",
        "--counts",
    ):
        ap.add_argument(k, required=True)
    ap.add_argument(
        "--splits",
        default=os.path.join(P.REPO, "data/splits/m3_speakers_commonvoice.json"),
    )
    ap.add_argument(
        "--exclusions",
        default=os.path.join(P.REPO, "data/validation/exclusions_commonvoice.json"),
    )
    a = ap.parse_args(argv)
    excluded = {k.split("/", 1)[-1] for k in json.load(open(a.exclusions))["speakers"]}
    excluded |= set(json.load(open(a.drop_clients))["sids"])
    for f in sorted(glob.glob(os.path.join(P.REPO, "bench/real/*.json"))):
        excluded |= set(
            re.findall(r"\b[0-9a-f]{16}\b", open(f, encoding="utf-8").read())
        )
    phone = P.read_ids(a.phone_list)
    rows, counts = pick(json.load(open(a.splits)), P.read_table(a.table), P.read_ids(a.dev_list), P.read_ids(a.locked_list),
                        excluded | phone)  # fmt: skip
    assert not {r[0] for r in rows} & phone
    counts["phone_list_size"] = len(phone)
    with open(a.out, "w", encoding="utf-8") as f:
        f.write("".join("\t".join(str(x) for x in r) + "\n" for r in rows))
    json.dump(
        {"picked": len(rows), "by_rule": counts},
        open(a.counts, "w"),
        indent=1,
        sort_keys=True,
    )
    print("picked", len(rows))


if __name__ == "__main__":
    main()
