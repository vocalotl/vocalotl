#!/usr/bin/env python3
"""Ids and fields of the Common Voice speaker tables with random ids (commonvoice.speakers.<version>.public.jsonl). Standard library only.
The tables were public until 2026-12-24 and are private now (data/private_files.json); the names stay. A public line has a random id (cv_ + 16 hex digits, drawn once per speaker and the same in every version), no accents and no hum keys; the lines are in the order of the random ids.
The id map (id in the private data -> public id) is commonvoice_public_ids.json in the private repository vocalotl/vocalotl-data. Never print, commit, cache or upload it, or a row of it, here.
Usage: public_ids.py check TABLE.jsonl ...               exit 1 if a public table has an accents or hum key, or an id that is not a random public id (prints counts only)
       public_ids.py restore MAP.json PUBLIC.jsonl OUT   for private runs: the table with the ids and the line order of the private data (OUT must not be published)"""

import json, os, re, secrets, sys

SCHEMA = "vocalotl-cv-public-ids/1"
PUBLIC_ID = re.compile(r"cv_[0-9a-f]{16}")
HASH = re.compile(r"[0-9a-f]{16,}", re.I)  # a hashed or raw client id


def is_hum_key(k):
    """A key is a hum key when one of its underscore-separated parts is `hum`: hum, hum_found_frac, hum_level_db, hum_mains_hz, hum_frac, f0g_hum_frac."""
    return "hum" in k.split("_")


def is_accent_key(k):
    return not {"accent", "accents"}.isdisjoint(k.lower().split("_"))


def strip(o, drop):
    """Copy of a JSON value without the keys for which drop(key) is true, at every depth (dicts inside dicts and lists)."""
    if isinstance(o, dict):
        return {k: strip(v, drop) for k, v in o.items() if not drop(k)}
    if isinstance(o, list):
        return [strip(v, drop) for v in o]
    return o


def dump(r):
    return json.dumps(r, separators=(",", ":"), sort_keys=True) + "\n"


def private_order(sid):
    return (len(sid), sid)


def load_map(path):
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    ids = d["ids"]
    ok = (
        d.get("schema") == SCHEMA
        and all(PUBLIC_ID.fullmatch(p) and s not in p for s, p in ids.items())
        and len(set(ids.values())) == len(ids)
    )
    if not ok:
        sys.exit("the id map is not valid")  # no detail: the log is public
    return ids


def save_map(path, ids):
    tmp = path + ".tmp"
    with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
        json.dump({"schema": SCHEMA, "ids": ids}, f, sort_keys=True, indent=0)
    os.replace(tmp, path)


def add_missing(ids, speakers):
    """Draws a random public id for every speaker without one. True if any was added."""
    used, n = set(ids.values()), len(ids)
    for s in speakers:
        while s not in ids:
            p = "cv_" + secrets.token_hex(8)
            if p not in used and s not in p:
                ids[s] = p
                used.add(p)
    return len(ids) > n


def public_lines(rows, ids):
    """The lines of the public table, in the order of the public ids."""
    out = []
    for r in rows:
        p = strip(r, lambda k: is_hum_key(k) or is_accent_key(k))
        p["speaker"] = ids[r["speaker"]]
        out.append(p)
    return [dump(p) for p in sorted(out, key=lambda p: p["speaker"])]


def problems(lines):
    """{what: number of lines} of everything a public table must not have."""
    found = {}

    def add(what):
        found[what] = found.get(what, 0) + 1

    def walk(o, top=False):
        if isinstance(o, dict):
            for k, v in o.items():
                if is_accent_key(k):
                    yield "accents key"
                if is_hum_key(k):
                    yield "hum key"
                if HASH.search(k):
                    yield "hashed id"
                if not (top and k in ("speaker", "version")):  # checked below; pipeline commits
                    yield from walk(v)
        elif isinstance(o, list):
            for v in o:
                yield from walk(v)
        elif isinstance(o, str) and HASH.search(o):
            yield "hashed id"

    seen, last, n = set(), "", 0
    for line in lines:
        n += 1
        r = json.loads(line)
        s = r.get("speaker")
        for what in set(walk(r, top=True)):
            add(what)
        if not (isinstance(s, str) and PUBLIC_ID.fullmatch(s)):
            add("speaker is not a random public id")
            continue
        if s in seen:
            add("repeated speaker")
        if s < last:
            add("not in the order of the public ids")
        seen.add(s)
        last = s
    if not n:
        add("empty table")
    return found


def check(paths):
    bad = False
    for p in paths:
        with open(p, encoding="utf-8") as f:
            found = problems(f)
        print(os.path.basename(p), "ok" if not found else "NOT PUBLIC: " + ", ".join(sorted(found)))
        bad = bad or bool(found)
    return not bad


def restore(map_path, table, out):
    back = {p: s for s, p in load_map(map_path).items()}
    with open(table, encoding="utf-8") as f:
        rows = [json.loads(line) for line in f]
    if any(r["speaker"] not in back for r in rows):
        sys.exit("the id map does not cover the table")
    for r in rows:
        r["speaker"] = back[r["speaker"]]
    rows.sort(key=lambda r: private_order(r["speaker"]))
    with os.fdopen(os.open(out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.writelines(dump(r) for r in rows)
    print(len(rows), "lines")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["check"] and len(a) > 1:
        sys.exit(0 if check(a[1:]) else 1)
    elif a[:1] == ["restore"] and len(a) == 4:
        restore(*a[1:])
    else:
        sys.exit(__doc__)
