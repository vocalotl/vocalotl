"""Speaker ids of the locked lists under bench/real/: the one exclusion every dev study uses. Standard library only.

    import lists; lists.locked_ids()          # set of speaker ids (str), every corpus

Locked = every JSON file in bench/real/ except DEV_LISTS (lists drawn for development, not for a locked score). A new JSON
list counts as locked until it is added to DEV_LISTS, so a forgotten list errs on the safe side. Ids: the keys of every
top-level object and the strings of every top-level array of a list file; scalars (seeds, rules, hashes) are skipped, and so
are top-level keys starting with "excluded" (speakers kept out of that draw, not members of it). Conservative: chapter-id keys
and the like may be counted as speaker ids too, which can only remove more speakers.
Docs: docs/research/locked-list-incident-2026-12-21.md."""

import glob, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
DEV_LISTS = ("m3b_dev_list.json",)


def locked_files(root=HERE):
    """Paths of the locked list files in root (bench/real by default), sorted."""
    return [p for p in sorted(glob.glob(os.path.join(root, "*.json"))) if os.path.basename(p) not in DEV_LISTS]


def ids_of(doc):
    """Speaker ids named in one list file (parsed JSON)."""
    out = set()
    for k, v in doc.items():
        if k.startswith("excluded"):
            continue
        if isinstance(v, dict):
            out |= {str(x) for x in v}
        elif isinstance(v, list):
            out |= {str(x) for x in v if isinstance(x, (str, int))}
    return out


def locked_ids(root=HERE):
    """Every speaker id named in a locked list under root."""
    out = set()
    for p in locked_files(root):
        with open(p, encoding="utf-8") as f:
            out |= ids_of(json.load(f))
    return out
