"""Speakers of the live weight and breathiness phone check (docs/research/prereg-live-vq-phone.md). Standard library only.
   python3 -I bench/livevq/phone_pick.py --table sessions_table.tsv --dev-list sessions_speakers_dev.txt
       --locked-list sessions_speakers_locked.locked.txt --drop-clients drop_clients.json --out LIST.txt --counts counts.json
Inputs are the private session table and lists of release cv-sessions and the R3 drop list of release cv-r3 (vocalotl-data), plus
data/splits/m3_speakers_commonvoice.json, data/validation/exclusions_commonvoice.json and every JSON list under bench/real/.
Eligible: Common Voice dev folds 0-3, labelled F or M, not touched or disputed, not excluded or dropped (R3), no 16-hex id of the
speaker in any bench/real list, not in the locked session list, and a session of at least MIN_CLIPS clips in the speaker's own subset.
Pool 1: the eligible speakers that are not in the dev session list (no earlier Common Voice study of this project read their sessions).
Pool 2: the eligible speakers in the dev session list (read by the voice-quality, pitch, rejection and band-limit studies).
Per sex, ordered by sha256("20261221:livevq-phone:<speaker>"): pool 1 first, then pool 2, the first PER_SEX. Session: the largest
qualifying one, ties to the earlier. LIST.txt (private): `<speaker>\\t<subset>\\t<session>\\t<sex>\\t<pool>` per line, the format
`crates/pipeline/adapters/sessions.read_speaker_list` reads (extra columns ignored). counts.json: aggregate counts only."""

import argparse, collections, glob, hashlib, json, os, re

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
MIN_CLIPS = 20
PER_SEX = 40
DEV_FOLDS = ("0", "1", "2", "3")


def order(s):
    return hashlib.sha256(f"20261221:livevq-phone:{s}".encode()).hexdigest()


def read_table(path):
    """{speaker: {dataset: {session: n_clips}}}"""
    out = collections.defaultdict(lambda: collections.defaultdict(dict))
    for l in open(path, encoding="utf-8"):
        f = l.rstrip("\n").split("\t")
        if len(f) != 5 or f[0] == "speaker":
            continue
        out[f[0]][f[1]][int(f[3])] = int(f[4])
    return out


def read_ids(path):
    return {
        l.split("\t")[0].strip()
        for l in open(path, encoding="utf-8")
        if l.strip() and not l.startswith("#")
    }


def best_session(sizes, min_clips=MIN_CLIPS):
    """Index of the largest session with at least min_clips clips (ties to the earlier), None if there is none."""
    ok = [(-n, k) for k, n in sizes.items() if n >= min_clips]
    return min(ok)[1] if ok else None


def pick(splits, table, dev, locked, excluded, per_sex=PER_SEX, min_clips=MIN_CLIPS):
    """-> ([(speaker, subset, session, sex, pool)], counts)."""
    counts = collections.Counter()
    pools = {(sx, p): [] for sx in ("F", "M") for p in (1, 2)}
    for s in splits["speakers"]:
        if s["corpus"] != "commonvoice" or str(s["fold"]) not in DEV_FOLDS:
            continue
        sx = s["label"]
        if sx not in ("F", "M"):
            counts["dropped_label"] += 1
            continue
        if s.get("touched") or s.get("disputed"):
            counts[f"{sx}/dropped_touched_or_disputed"] += 1
            continue
        sp = s["speaker"]
        if sp in excluded:
            counts[f"{sx}/dropped_excluded"] += 1
            continue
        if sp in locked:
            counts[f"{sx}/dropped_locked"] += 1
            continue
        own = [d for d in table.get(sp, {}) if d.endswith("-" + s["subset"])]
        k = best_session(table[sp][own[0]], min_clips) if len(own) == 1 else None
        if k is None:
            counts[f"{sx}/dropped_no_session_of_{min_clips}"] += 1
            continue
        p = 2 if sp in dev else 1
        counts[f"{sx}/eligible_pool{p}"] += 1
        pools[(sx, p)].append((sp, s["subset"], k, sx, p))
    out = []
    for sx in ("F", "M"):
        cand = sorted(pools[(sx, 1)], key=lambda r: order(r[0])) + sorted(
            pools[(sx, 2)], key=lambda r: order(r[0])
        )
        got = cand[:per_sex]
        out += got
        for p in (1, 2):
            counts[f"{sx}/picked_pool{p}"] = sum(1 for r in got if r[4] == p)
    return sorted(out), dict(sorted(counts.items()))


def main(argv=None):
    ap = argparse.ArgumentParser()
    for k in (
        "--table",
        "--dev-list",
        "--locked-list",
        "--drop-clients",
        "--out",
        "--counts",
    ):
        ap.add_argument(k, required=True)
    ap.add_argument(
        "--splits",
        default=os.path.join(REPO, "data/splits/m3_speakers_commonvoice.json"),
    )
    ap.add_argument(
        "--exclusions",
        default=os.path.join(REPO, "data/validation/exclusions_commonvoice.json"),
    )
    a = ap.parse_args(argv)
    excluded = {k.split("/", 1)[-1] for k in json.load(open(a.exclusions))["speakers"]}
    excluded |= set(json.load(open(a.drop_clients))["sids"])
    for f in sorted(glob.glob(os.path.join(REPO, "bench/real/*.json"))):
        excluded |= set(
            re.findall(r"\b[0-9a-f]{16}\b", open(f, encoding="utf-8").read())
        )
    rows, counts = pick(
        json.load(open(a.splits)),
        read_table(a.table),
        read_ids(a.dev_list),
        read_ids(a.locked_list),
        excluded,
    )
    with open(a.out, "w", encoding="utf-8") as f:
        f.write("".join(f"{s}\t{sub}\t{k}\t{sx}\t{p}\n" for s, sub, k, sx, p in rows))
    json.dump(
        {"picked": len(rows), "by_rule": counts},
        open(a.counts, "w"),
        indent=1,
        sort_keys=True,
    )
    print("picked", len(rows))


if __name__ == "__main__":
    main()
