"""python3 -I join.py ROWS.jsonl FEATURES_DIR OUT.jsonl: the features of every version next to its row of measure.mjs."""

import glob, json, os, sys

rows, where, out = sys.argv[1:]
feats = {}
for p in glob.glob(os.path.join(where, "*.json")):
    with open(p) as f:
        d = json.load(f)
    for v, x in d["f"].items():
        feats[(d["corpus"], d["speaker"], d["length"], v)] = x
with open(rows) as f, open(out, "w") as o:
    for r in map(json.loads, f):
        r["f"] = feats.pop((r["corpus"], r["speaker"], r["length"], r["variant"]))
        o.write(json.dumps(r, separators=(",", ":")) + "\n")
if feats:
    sys.exit(f"{len(feats)} versions without a row")
