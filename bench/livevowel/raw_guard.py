"""No locked or confirm speaker may enter the exploratory study: python3 -I bench/livevowel/raw_guard.py [LIST.txt]
LIST.txt: a private speaker list (tab separated, speaker first, split sixth). Prints counts only; exits 1 on a hit."""

import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def bad(speakers, confirm, locked):
    """Speakers that may not be used."""
    return set(speakers) & (set(confirm) | set(locked))


def main(a):
    sys.path.insert(0, os.path.join(HERE, "../real"))
    import lists

    locked = lists.locked_ids()
    sets = []
    for f in ("clean_speakers2.json", "free_speakers.json", "../held/speakers.json"):
        with open(os.path.join(HERE, f)) as h:
            d = json.load(h)
        sets.append(
            [
                [s for sx in ("F", "M") for s in d[split][sx]]
                for split in ("explore", "confirm")
            ]
        )
    if a:
        cv = os.path.join(HERE, "../real/m3b_test_list_v3_commonvoice.json")
        if not os.path.exists(cv):
            raise SystemExit(
                "first run data/private_files.py: a locked list is private"
            )
        with open(a[0], encoding="utf-8") as h:
            rows = [l.rstrip("\n").split("\t") for l in h if l.strip()]
        if any(r[5] != "explore" for r in rows):
            raise SystemExit("the list holds speakers that are not explore")
        sets.append([[r[0] for r in rows], []])
    hits = sum(len(bad(e, c, locked)) for e, c in sets)
    print(
        "explore speakers checked:", sum(len(e) for e, _ in sets), "not allowed:", hits
    )
    raise SystemExit(1 if hits else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
