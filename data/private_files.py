#!/usr/bin/env python3
"""The Common Voice files that are kept privately (list: data/private_files.json). Standard library only.
  python3 -I data/private_files.py restore   puts all of them back at their paths; needs `gh` with a token for the private repository (GH_TOKEN: DATA_REPO_TOKEN)
  python3 -I data/private_files.py check     compares the files that are here with the list
A file whose size, sha256 or git blob id differs from the list stops it, and then none is written. The paths are in .gitignore.
Never commit, print, cache or upload the files. Output: names and counts only."""

import gzip, hashlib, json, os, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
REPO, FOLDER = "vocalotl/vocalotl-data", "from-public"


def listed(root=ROOT):
    with open(os.path.join(root, "data/private_files.json"), encoding="utf-8") as f:
        return json.load(f)["files"]


def entry(path, data):
    blob = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
    return {"path": path, "sha256": hashlib.sha256(data).hexdigest(), "git_blob": blob, "bytes": len(data)}


def fetch(path):
    """One file of the private repository; tables are gzipped there."""
    packed = path.endswith(".jsonl")
    api = f"repos/{REPO}/contents/{FOLDER}/{path}" + (".gz" if packed else "")
    p = subprocess.run(["gh", "api", "-H", "Accept: application/vnd.github.raw", api], capture_output=True)
    if p.returncode:
        sys.exit(f"{path}: not to be had from the private repository (is GH_TOKEN the DATA_REPO_TOKEN?)")
    return gzip.decompress(p.stdout) if packed else p.stdout


def restore(root=ROOT, get=fetch):
    entries = listed(root)
    data = [get(e["path"]) for e in entries]
    wrong = [e["path"] for e, d in zip(entries, data) if entry(e["path"], d) != e]
    if wrong:
        sys.exit("not the listed content, nothing written: " + ", ".join(wrong))
    for e, d in zip(entries, data):
        p = os.path.join(root, e["path"])
        with os.fdopen(os.open(p + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as f:
            f.write(d)
        os.replace(p + ".tmp", p)
    print(len(entries), "private files restored")


def check(root=ROOT):
    here = [e for e in listed(root) if os.path.exists(os.path.join(root, e["path"]))]
    wrong = []
    for e in here:
        with open(os.path.join(root, e["path"]), "rb") as f:
            if entry(e["path"], f.read()) != e:
                wrong.append(e["path"])
    print(f"{len(here)} private files here, {len(wrong)} not as listed", *wrong)
    return not wrong


if __name__ == "__main__":
    if sys.argv[1:] == ["restore"]:
        restore()
    elif sys.argv[1:] == ["check"]:
        sys.exit(0 if check() else 1)
    else:
        sys.exit(__doc__)
