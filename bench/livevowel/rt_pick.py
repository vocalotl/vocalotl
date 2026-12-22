"""Common Voice speakers of the live resonance retraining study (docs/research/prereg-live-vowels-2.md). Standard library only.
   python3 -I bench/livevowel/rt_pick.py --table sessions_table.tsv --dev-list sessions_speakers_dev.txt
       --locked-list sessions_speakers_locked.locked.txt --drop-clients drop_clients.json --earlier LIST.txt [--earlier LIST.txt ...]
       --out LIST.txt --counts counts.json
Pool: the rule of bench/livevq/phone_pick.py (Common Voice dev folds 0-3, F or M, not touched, disputed, excluded or dropped, no 16-hex
id in any JSON under bench/, not in the locked session list), and in no private list of an earlier live study (every --earlier file).
- explore and confirm: further not in the dev session list, with a session of at least EVAL_CLIPS clips; per sex, ordered by
  sha256("20261222:livereso2:<speaker>"): the first 10 explore, the next 30 confirm.
- train and check (label check, never trained on): the other pool speakers whose largest session holds TRAIN_MIN to TRAIN_MAX clips, too
  few for this study's takes, so the speakers with long sessions are kept for future studies; per sex, ordered by
  sha256("20261222:livereso2:train:<speaker>"): the first 20 check, the next N_TRAIN train (or all).
LIST.txt (private), `<speaker>\\t<subset>\\t<session>\\t<sex>\\t<pool>\\t<split>`; counts.json: aggregate counts only."""

import argparse, collections, glob, hashlib, json, os, re, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../livevq"))
import phone_pick as P  # noqa: E402

N_EXPLORE, N_CONFIRM, EVAL_CLIPS = 10, 30, 40
N_CHECK, N_TRAIN, TRAIN_MIN, TRAIN_MAX = 20, 700, 8, 39


def order(s, tag=""):
    return hashlib.sha256(f"20261222:livereso2:{tag}{s}".encode()).hexdigest()


def pick(splits, table, dev, locked, excluded):
    """-> ([(speaker, subset, session, sex, pool, split)], counts). `excluded` holds the earlier live studies' speakers."""
    rows, _ = P.pick(splits, table, dev, locked, excluded, per_sex=10**9, min_clips=TRAIN_MIN)
    size = {r[0]: table[r[0]][next(d for d in table[r[0]] if d.endswith("-" + r[1]))][r[2]] for r in rows}
    out, counts = [], collections.Counter()
    for sx in ("F", "M"):
        mine = [r for r in rows if r[3] == sx]
        for n in (8, 20, 30, 40, 50, 60):
            counts[f"{sx}/pool1_session_of_{n}"] = sum(1 for r in mine if r[4] == 1 and size[r[0]] >= n)
        ev = sorted((r for r in mine if r[4] == 1 and size[r[0]] >= EVAL_CLIPS), key=lambda r: order(r[0]))[: N_EXPLORE + N_CONFIRM]
        tr = sorted((r for r in mine if TRAIN_MIN <= size[r[0]] <= TRAIN_MAX), key=lambda r: order(r[0], "train:"))
        counts[f"{sx}/train_pool"] = len(tr)
        out += [r + ("explore" if i < N_EXPLORE else "confirm",) for i, r in enumerate(ev)]
        out += [r + ("check" if i < N_CHECK else "train",) for i, r in enumerate(tr[: N_CHECK + N_TRAIN])]
        for sp in ("explore", "confirm", "check", "train"):
            counts[f"{sx}/picked_{sp}"] = sum(1 for r in out if r[3] == sx and r[5] == sp)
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
    for f in a.earlier:
        ids = P.read_ids(f)
        assert ids, "an earlier study's list is empty"
        earlier |= ids
    locked = P.read_ids(a.locked_list)
    rows, counts = pick(json.load(open(a.splits)), P.read_table(a.table), P.read_ids(a.dev_list), locked, excluded | earlier)
    got = [r[0] for r in rows]
    assert len(set(got)) == len(got) and not set(got) & (earlier | excluded | locked)
    counts["earlier_live_lists_size"] = len(earlier)
    with open(a.out, "w", encoding="utf-8") as f:
        f.write("".join("\t".join(str(x) for x in r) + "\n" for r in rows))
    json.dump({"picked": len(rows), "by_rule": counts}, open(a.counts, "w"), indent=1, sort_keys=True)
    print("picked", len(rows))


if __name__ == "__main__":
    main()
